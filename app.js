(() => {
  "use strict";
  const clean=new URL(location.href);
  [...clean.searchParams.keys()].filter(k=>k.startsWith("utm_")).forEach(k=>clean.searchParams.delete(k));
  if(clean.href!==location.href)history.replaceState(null,"",clean.href);
  const errors=[];
  const logError=m=>{errors.push(String(m).slice(0,200));if(errors.length>5)errors.shift();};
  addEventListener("error",e=>logError(e.message));
  addEventListener("unhandledrejection",e=>logError(e.reason));
  const KEY = "of-course-v1";
  const CATEGORIES = ["Fruits et légumes","Produits laitiers","Viandes et poissons","Épicerie salée","Épicerie sucrée","Pain et céréales","Boissons","Surgelés","Hygiène et entretien","Autre"];
  const EMOJI = {"Fruits et légumes":"🥕","Produits laitiers":"🧀","Viandes et poissons":"🥩","Épicerie salée":"🥫","Épicerie sucrée":"🍪","Pain et céréales":"🥖","Boissons":"🥤","Surgelés":"🧊","Hygiène et entretien":"🧼","Autre":"🛒"};
  const $ = id => document.getElementById(id);
  const today = () => { const d=new Date(); return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2));
  let state = loadState(), stockFilter = "all", stream = null, scannerActive = false, toastTimer;

  function blankState(){return {products:[],lists:[{id:uid(),name:"Mes courses",items:[]}],activeList:null,recipes:[]};}
  function loadState(){
    try { const s=JSON.parse(localStorage.getItem(KEY)); if(s&&Array.isArray(s.products)&&Array.isArray(s.lists)){if(!s.lists.length)s.lists=[{id:uid(),name:"Mes courses",items:[]}];return s;} } catch(e){}
    const s=blankState();s.activeList=s.lists[0].id;return s;
  }
  function save(){localStorage.setItem(KEY,JSON.stringify(state));renderAll();window.dispatchEvent(new Event("ofc-save"));}
  function esc(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600);}
  function productById(id){return state.products.find(p=>p.id===id);}
  function activeList(){return state.lists.find(l=>l.id===state.activeList)||state.lists[0];}
  function categoryFor(product){
    const c=(product.categories||"").toLowerCase();
    if(/milk|dairy|cheese|cream|yogurt|lait|fromage|crème|yaourt/.test(c))return "Produits laitiers";
    if(/fruit|vegetable|plant|legume|fruit|légume/.test(c))return "Fruits et légumes";
    if(/meat|fish|poultry|viande|poisson|charcuterie/.test(c))return "Viandes et poissons";
    if(/beverage|drink|boisson|water|juice/.test(c))return "Boissons";
    if(/bread|cereal|pasta|rice|pain|céréale|pâte|riz/.test(c))return "Pain et céréales";
    if(/frozen|surgelé/.test(c))return "Surgelés";
    if(/sweet|chocolate|biscuit|confectionery|sucré|chocolat|biscuit/.test(c))return "Épicerie sucrée";
    if(/canned|sauce|salt|soup|conserve|sauce|salé/.test(c))return "Épicerie salée";
    return "Autre";
  }
  function addProduct(p){
    const exists=state.products.find(x=>x.barcode&&p.barcode&&x.barcode===p.barcode);
    if(exists){Object.assign(exists,p);save();toast("Produit déjà présent : fiche actualisée.");return exists;}
    const product={id:uid(),name:p.name.trim(),category:p.category||"Autre",image:p.image||"",inStock:!!p.inStock,purchaseDate:p.purchaseDate||(p.inStock?today():""),barcode:p.barcode||"",brand:p.brand||""};
    state.products.push(product);save();toast("Produit ajouté à ton inventaire 🧡");return product;
  }
  function productCard(p){
    return `<article class="product-card ${p.inStock?"":"out"}" data-product="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.name)} : ${p.inStock?"en stock":"manquant"}. Cliquer pour changer le stock">
      <div class="product-photo">${p.image?`<img loading="lazy" src="${esc(p.image.replace(/(openfoodfacts\.org\/.+)\.200\.jpg$/,"$1.400.jpg"))}" alt="${esc(p.name)}" onerror="this.remove();this.parentElement.insertAdjacentHTML('beforeend','<span class=&quot;fallback&quot;>🛒</span>')">`:`<span class="fallback">${EMOJI[p.category]||"🛒"}</span>`}<span class="stock-dot">${p.inStock?"✓ En stock":"À acheter"}</span></div>
      <button class="card-edit" data-edit="${esc(p.id)}" aria-label="Modifier ${esc(p.name)}">✎</button>
      <div class="product-name">${esc(p.name)}</div><p class="product-meta">${esc(p.category)}</p>
      ${p.purchaseDate?`<p class="product-date">Acheté le ${formatDate(p.purchaseDate)}</p>`:""}
    </article>`;
  }
  function formatDate(s){if(!s)return "";const [y,m,d]=s.split("-");return `${d}/${m}/${y}`;}
  const chosenCats=new Set(); let page=1; const PER_PAGE=30;
  function renderInventory(){
    $("categoryPills").innerHTML=["",...CATEGORIES].map(c=>{const on=c?chosenCats.has(c):!chosenCats.size;return `<button type="button" class="pill ${on?"active":""}" aria-pressed="${on}" data-cat="${esc(c)}">${esc(c||"Toutes")}</button>`;}).join("");
    const q=$("inventorySearch").value.trim().toLocaleLowerCase("fr");
    const products=state.products.filter(p=>(stockFilter==="all"||(stockFilter==="in"?p.inStock:!p.inStock))&&(!chosenCats.size||chosenCats.has(p.category))&&(!q||p.name.toLocaleLowerCase("fr").includes(q)));
    const pages=Math.max(1,Math.ceil(products.length/PER_PAGE));page=Math.min(page,pages);
    $("inventoryGrid").innerHTML=products.slice((page-1)*PER_PAGE,page*PER_PAGE).map(productCard).join("");
    $("pager").classList.toggle("hidden",pages<2);$("pageInfo").textContent=`Page ${page} / ${pages} · ${products.length} produits`;
    $("prevPage").disabled=page===1;$("nextPage").disabled=page===pages;
    $("inventoryEmpty").classList.toggle("hidden",products.length>0);
    $("inventoryGrid").classList.toggle("hidden",products.length===0);
  }
  function renderStats(){
    $("statIn").textContent=state.products.filter(p=>p.inStock).length;
    $("statOut").textContent=state.products.filter(p=>!p.inStock).length;
    const list=activeList();$("statList").textContent=list?list.items.filter(i=>!i.done).length:0;
  }
  function renderSelects(){
    $("productCategory").innerHTML=CATEGORIES.map(c=>`<option>${esc(c)}</option>`).join("");
    $("shoppingProductSelect").innerHTML='<option value="">Choisir un produit…</option>'+state.products.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.inStock?"":" · manquant"}</option>`).join("");
    $("listSelect").innerHTML=state.lists.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("");
    if(activeList())$("listSelect").value=activeList().id;
    $("recipeIngredients").innerHTML=state.products.slice().sort((a,b)=>a.name.localeCompare(b.name,"fr")).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.inStock?"":" (manquant)"}</option>`).join("");
  }
  function renderShopping(){
    const l=activeList();if(!l)return;
    const pending=l.items.filter(i=>!i.done).length,done=l.items.length-pending,pct=l.items.length?Math.round(done/l.items.length*100):0;
    $("progressText").textContent=`${done} / ${l.items.length} achetés`;$("progressPercent").textContent=pct+" %";$("progressBar").style.width=pct+"%";
    $("shoppingItems").innerHTML=l.items.map(i=>{const p=productById(i.productId);return `<div class="shopping-item ${i.done?"done":""}"><input type="checkbox" data-check="${esc(i.id)}" ${i.done?"checked":""} aria-label="Marquer ${esc(p?.name||i.name)} comme acheté">${p?.image?`<img src="${esc(p.image)}" alt="">`:`<span style="font-size:27px">${EMOJI[p?.category]||"🛒"}</span>`}<span class="item-name">${esc(p?.name||i.name)}</span><button class="remove-item" data-remove="${esc(i.id)}" aria-label="Retirer de la liste">×</button></div>`;}).join("");
    $("shoppingEmpty").classList.toggle("hidden",l.items.length>0);$("shoppingItems").classList.toggle("hidden",!l.items.length);
  }
  function renderRecipes(){
    $("recipeGrid").innerHTML=state.recipes.map(r=>{
      const ps=r.productIds.map(productById).filter(Boolean),missing=ps.filter(p=>!p.inStock).length;
      return `<article class="recipe-card"><h3>🍽️ ${esc(r.name)}</h3><p>${ps.length} ingrédient${ps.length>1?"s":""} · ${missing?missing+" manquant"+(missing>1?"s":""):"Tout est disponible"}</p><div class="recipe-actions"><button class="secondary-btn" data-recipe-edit="${esc(r.id)}">Modifier</button><button class="primary-btn" data-recipe-list="${esc(r.id)}">Faire les courses</button></div></article>`;
    }).join("");
    $("recipesEmpty").classList.toggle("hidden",state.recipes.length>0);
    $("recipeGrid").classList.toggle("hidden",!state.recipes.length);
  }
  function renderAll(){renderSelects();renderInventory();renderShopping();renderRecipes();renderStats();}
  let picked=null;
  function openProduct(p){
    picked=null;resetProductPicker();$("productPicker").classList.toggle("hidden",!!p);
    $("productDialogTitle").textContent=p?"Modifier le produit":"Ajouter un produit";
    $("productId").value=p?.id||"";$("productName").value=p?.name||"";$("productCategory").value=p?.category||"Autre";
    $("productImage").value=p?.image||"";$("productDate").value=p?.purchaseDate||"";$("productInStock").checked=p?p.inStock:true;
    $("deleteProductBtn").classList.toggle("hidden",!p);$("productDialog").showModal();
  }
  function switchTab(tab){
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
    document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+tab));
    if(tab==="catalog")$("catalogSearch").focus({preventScroll:true});
  }
  function addToList(productId,list=activeList()){
    if(!productId||!list)return;
    if(!list.items.some(i=>i.productId===productId&&!i.done))list.items.push({id:uid(),productId,done:false});
    save();toast("Ajouté à la liste de courses.");
  }
  function completeShoppingItem(itemId,checked){
    const l=activeList(),item=l?.items.find(i=>i.id===itemId);if(!item)return;
    item.done=checked;const p=productById(item.productId);
    if(p){p.inStock=checked;p.purchaseDate=checked?today():"";}
    save();if(p)toast(checked?`${p.name} ajouté au stock !`:`${p.name} retiré du stock.`);
  }
  const cache=new Map(); let searchTimes=[], searchTimer, searchId=0;
  const brandOf=p=>Array.isArray(p.brands)?p.brands.join(", "):(p.brands||"");
  const imageOf=p=>p.image_front_small_url||p.image_front_url||p.image_url||"";
  // search.openfoodfacts.org bloque les navigateurs (pas d'en-tête CORS) : on utilise world.openfoodfacts.org.
  async function fetchSearch(term,attempt=1){
    searchTimes=searchTimes.filter(t=>Date.now()-t<60000);
    if(searchTimes.length>=10)throw new Error("limit");
    searchTimes.push(Date.now());
    const params=new URLSearchParams({search_terms:term,search_simple:"1",action:"process",json:"1",page_size:"90",lc:"fr",cc:"fr",sort_by:"unique_scans_n",fields:"code,product_name,product_name_fr,brands,image_front_small_url,image_front_url,image_url,categories,categories_tags"});
    try{
      const res=await fetch("https://world.openfoodfacts.org/cgi/search.pl?"+params);
      if(!res.ok)throw new Error("HTTP "+res.status);
      return (await res.json()).products||[];
    }catch(e){
      // Ce service est parfois surchargé : un second essai suffit souvent.
      if(attempt>=3)throw e;
      await new Promise(r=>setTimeout(r,attempt*1500));
      return fetchSearch(term,attempt+1);
    }
  }
  let catalogPage=1;
  function hideCatalogPager(){$("catalogPager").classList.add("hidden");}
  function showCatalogPage(n){
    const all=$("catalogResults")._offProducts||[],pages=Math.ceil(all.length/18);
    catalogPage=n;const first=(n-1)*18;
      $("catalogResults").innerHTML=all.slice(first,first+18).map((p,n)=>{const i=first+n;const img=imageOf(p),category=categoryFor(p);return `<article class="product-card"><div class="product-photo">${img?`<img loading="lazy" src="${esc(img)}" alt="${esc(p.product_name)}">`:`<span class="fallback">${EMOJI[category]||"🛒"}</span>`}</div><div class="product-name">${esc(p.product_name)}</div><p class="product-meta">${esc(p.brands||category)}</p><button class="secondary-btn" style="width:100%;margin-top:9px" data-import="${i}">＋ Ajouter</button></article>`;}).join("");
    $("catalogPager").classList.toggle("hidden",pages<2);$("catalogPageInfo").textContent=`Page ${n} / ${pages}`;
    $("catalogPrev").disabled=n===1;$("catalogNext").disabled=n===pages;
  }
  async function searchOFF(raw){
    hideCatalogPager();
    clearTimeout(searchTimer);
    const status=$("catalogStatus"),results=$("catalogResults"),id=++searchId;
    const term=raw.replace(/[^\p{L}\p{N}\s'’-]/gu," ").trim().toLocaleLowerCase("fr");
    results.innerHTML="";results._offProducts=[];
    if(term.length<3){status.textContent="Saisis au moins 3 lettres.";return;}
    status.textContent="Recherche en cours…";
    try{
      let hits=cache.get(term);
      if(!hits){
        hits=await fetchSearch(term);
        cache.set(term,hits);
      }
      if(id!==searchId)return;
      // Les noms qui commencent par le mot cherché passent en premier.
      const rank=p=>{const n=p.product_name.toLocaleLowerCase("fr");return n.startsWith(term)?0:n.includes(term)?1:2;};
      const products=hits.map(p=>({...p,product_name:p.product_name_fr||p.product_name,brands:brandOf(p),categories:[].concat(p.categories||[],p.categories_tags||[]).join(",")})).filter(p=>p.product_name).sort((x,y)=>rank(x)-rank(y)||!imageOf(x)-!imageOf(y));
      if(!products.length){status.textContent="Aucun résultat. Essaie un autre mot ou ajoute le produit manuellement.";return;}
      status.textContent=`${products.length} résultat(s) · Open Food Facts`;
      results._offProducts=products;showCatalogPage(1);
    }catch(e){
      if(id!==searchId)return;
      status.textContent=e.message==="limit"?"Trop de recherches d’affilée. Réessaie dans une minute.":"Open Food Facts ne répond pas. Vérifie ta connexion ou réessaie dans un instant.";
      logError("Recherche : "+e.message);
    }
  }
  async function lookupBarcode(code){
    code=String(code||"").replace(/\D/g,"");if(code.length<8){toast("Code-barres invalide.");return;}
    hideCatalogPager();$("catalogStatus").textContent="Recherche du code-barres…";
    try{
      const res=await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,image_front_url,image_url,categories`);
      if(!res.ok)throw new Error();
      const data=await res.json();if(data.status!==1||!data.product?.product_name){$("catalogStatus").textContent="Produit introuvable dans Open Food Facts. Tu peux l’ajouter manuellement.";return;}
      const p=data.product;showOFFProduct(p);$("catalogStatus").textContent="Produit trouvé ! Vérifie les informations puis ajoute-le.";
    }catch(e){$("catalogStatus").textContent="Erreur lors de la recherche du code-barres.";}
  }
  function showOFFProduct(p){
    hideCatalogPager();
    const img=p.image_front_url||p.image_url||"",category=categoryFor(p);
    $("catalogResults").innerHTML=`<article class="product-card"><div class="product-photo">${img?`<img src="${esc(img)}" alt="${esc(p.product_name)}">`:`<span class="fallback">${EMOJI[category]||"🛒"}</span>`}</div><div class="product-name">${esc(p.product_name)}</div><p class="product-meta">${esc(p.brands||category)} · ${esc(p.code||"")}</p><button class="primary-btn" style="width:100%;margin-top:9px" id="importBarcodeResult">Ajouter à mon inventaire</button></article>`;
    $("importBarcodeResult").addEventListener("click",()=>{addProduct({name:p.product_name,category,image:img,inStock:true,purchaseDate:today(),barcode:p.code||"",brand:p.brands||""});$("catalogResults").innerHTML="";});
  }
  let onCode;
  function scanned(code){$("scanDialog").close();stopScanner();onCode(code);}
  async function startScanner(callback){
    onCode=callback;$("barcodeInput").value="";$("scanDialog").showModal();$("scannerHint").textContent="Place le code-barres face à la caméra.";
    if(!("BarcodeDetector" in window)){ $("scannerHint").textContent="Le scan caméra n’est pas pris en charge par ce navigateur. Saisis le code-barres ci-dessous ou utilise Chrome sur Android.";return;}
    try{
      const detector=new BarcodeDetector({formats:["ean_13","ean_8","upc_a","upc_e"]});
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!$("scanDialog").open){stopScanner();return;}
      const video=$("scannerVideo");video.srcObject=stream;await video.play();scannerActive=true;
      const scan=async()=>{if(!scannerActive)return;try{const codes=await detector.detect(video);if(codes.length){scanned(codes[0].rawValue);return;}}catch(e){}requestAnimationFrame(scan);};requestAnimationFrame(scan);
    }catch(e){$("scannerHint").textContent="Accès caméra refusé ou indisponible. Saisis le code-barres manuellement.";}
  }
  function stopScanner(){scannerActive=false;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}$("scannerVideo").srcObject=null;}
  // Le <select> caché garde la sélection ; la liste visible en est le reflet.
  function renderIngredients(){
    const opts=Array.from($("recipeIngredients").options),name=o=>esc(productById(o.value)?.name||o.textContent);
    $("ingredientList").innerHTML=opts.filter(o=>o.selected).map(o=>`<li><span>${name(o)}</span><button type="button" class="secondary-btn" data-drop="${esc(o.value)}" aria-label="Retirer ${name(o)}">Retirer</button></li>`).join("")||'<li class="muted">Aucun ingrédient pour le moment.</li>';
    $("ingredientAdd").innerHTML='<option value="">Choisir un produit…</option>'+opts.filter(o=>!o.selected).map(o=>`<option value="${esc(o.value)}">${name(o)}</option>`).join("");
  }
  function setIngredient(id,on){const o=Array.from($("recipeIngredients").options).find(x=>x.value===id);if(o)o.selected=on;renderIngredients();}
  $("ingredientList").addEventListener("click",e=>{const b=e.target.closest("[data-drop]");if(b)setIngredient(b.dataset.drop,false);});
  $("ingredientAdd").addEventListener("change",e=>setIngredient(e.target.value,true));
  function openRecipe(r){
    resetRecipePicker();
    $("recipeDialogTitle").textContent=r?"Modifier la recette":"Nouvelle recette";$("recipeId").value=r?.id||"";$("recipeName").value=r?.name||"";
    const sel=$("recipeIngredients");Array.from(sel.options).forEach(o=>o.selected=!!r?.productIds.includes(o.value));
    renderIngredients();$("deleteRecipeBtn").classList.toggle("hidden",!r);$("recipeDialog").showModal();
  }

  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
  $("addProductBtn").onclick=$("emptyAddBtn").onclick=()=>openProduct();
  $("inventorySearch").addEventListener("input",()=>{page=1;renderInventory();});
  $("categoryPills").addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(!b)return;const c=b.dataset.cat;if(!c)chosenCats.clear();else if(chosenCats.has(c))chosenCats.delete(c);else chosenCats.add(c);page=1;renderInventory();});
  const turn=d=>{page+=d;renderInventory();$("categoryPills").scrollIntoView?.({block:"start"});};
  $("prevPage").onclick=()=>turn(-1);$("nextPage").onclick=()=>turn(1);
  $("stockFilters").addEventListener("click",e=>{const b=e.target.closest("[data-stock]");if(!b)return;stockFilter=b.dataset.stock;page=1;document.querySelectorAll("#stockFilters .pill").forEach(x=>x.classList.toggle("active",x===b));renderInventory();});
  $("inventoryGrid").addEventListener("click",e=>{
    const edit=e.target.closest("[data-edit]");if(edit){e.stopPropagation();openProduct(productById(edit.dataset.edit));return;}
    const card=e.target.closest("[data-product]");if(card){const p=productById(card.dataset.product);if(p){p.inStock=!p.inStock;p.purchaseDate=p.inStock?today():"";save();toast(p.inStock?"Produit remis en stock.":"Produit marqué comme manquant.");}}
  });
  $("inventoryGrid").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-product]")){e.preventDefault();e.target.click();}});
  $("productForm").addEventListener("submit",e=>{e.preventDefault();const id=$("productId").value,p=productById(id);const data={name:$("productName").value.trim(),category:$("productCategory").value,image:$("productImage").value.trim(),inStock:$("productInStock").checked,purchaseDate:$("productDate").value,barcode:p?.barcode||picked?.barcode||"",brand:p?.brand||picked?.brand||""};if(!data.name)return;if(data.inStock&&!data.purchaseDate)data.purchaseDate=today();if(p)Object.assign(p,data);else addProduct(data);$("productDialog").close();save();});
  $("deleteProductBtn").onclick=()=>{const id=$("productId").value;state.products=state.products.filter(p=>p.id!==id);state.lists.forEach(l=>l.items=l.items.filter(i=>i.productId!==id));state.recipes.forEach(r=>r.productIds=r.productIds.filter(x=>x!==id));$("productDialog").close();save();toast("Produit supprimé.");};
  $("newListBtn").onclick=()=>$("newListDialog").showModal();
  $("newListForm").addEventListener("submit",e=>{e.preventDefault();const name=$("newListName").value.trim();if(!name)return;const l={id:uid(),name,items:[]};state.lists.push(l);state.activeList=l.id;$("newListName").value="";$("newListDialog").close();save();});
  $("listSelect").onchange=e=>{state.activeList=e.target.value;renderAll();};
  $("addToListBtn").onclick=()=>{const id=$("shoppingProductSelect").value;if(!id){toast("Choisis un produit.");return;}addToList(id);};
  $("shoppingItems").addEventListener("change",e=>{if(e.target.matches("[data-check]"))completeShoppingItem(e.target.dataset.check,e.target.checked);});
  $("shoppingItems").addEventListener("click",e=>{const b=e.target.closest("[data-remove]");if(b){const l=activeList();l.items=l.items.filter(i=>i.id!==b.dataset.remove);save();}});
  $("newRecipeBtn").onclick=()=>openRecipe();
  $("recipeGrid").addEventListener("click",e=>{
    const edit=e.target.closest("[data-recipe-edit]");if(edit){openRecipe(state.recipes.find(r=>r.id===edit.dataset.recipeEdit));return;}
    const make=e.target.closest("[data-recipe-list]");if(make)shopRecipes(state.recipes.filter(r=>r.id===make.dataset.recipeList));
  });
  $("recipeForm").addEventListener("submit",e=>{e.preventDefault();const id=$("recipeId").value,old=state.recipes.find(r=>r.id===id),data={name:$("recipeName").value.trim(),productIds:Array.from($("recipeIngredients").selectedOptions).map(o=>o.value)};if(!data.name)return;if(old)Object.assign(old,data);else state.recipes.push({id:uid(),...data});$("recipeDialog").close();save();});
  $("deleteRecipeBtn").onclick=()=>{state.recipes=state.recipes.filter(r=>r.id!==$("recipeId").value);$("recipeDialog").close();save();};
  $("catalogSearchBtn").onclick=()=>searchOFF($("catalogSearch").value);
  $("catalogSearch").addEventListener("input",e=>{clearTimeout(searchTimer);const v=e.target.value;if(v.trim().length>=3)searchTimer=setTimeout(()=>searchOFF(v),900);});
  $("catalogSearch").addEventListener("keydown",e=>{if(e.key==="Enter")searchOFF(e.target.value);});
  $("catalogResults").addEventListener("click",e=>{const b=e.target.closest("[data-import]");if(!b)return;const p=$("catalogResults")._offProducts?.[Number(b.dataset.import)];if(!p)return;addProduct({name:p.product_name,category:categoryFor(p),image:imageOf(p),inStock:true,purchaseDate:today(),barcode:p.code||"",brand:p.brands||""});b.textContent="✓ Ajouté";b.disabled=true;});
  $("scanBtn").onclick=()=>startScanner(lookupBarcode);$("closeScannerBtn").onclick=()=>$("scanDialog").close();
  $("scanDialog").addEventListener("close",stopScanner);
  $("barcodeLookupBtn").onclick=()=>scanned($("barcodeInput").value);
  $("barcodeInput").addEventListener("keydown",e=>{if(e.key==="Enter")scanned(e.target.value);});
  $("manualCatalogBtn").onclick=()=>{switchTab("inventory");openProduct();};
  $("exportBtn").onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="of-course-sauvegarde.json";a.click();URL.revokeObjectURL(url);toast("Sauvegarde exportée.");};
  document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>b.closest("dialog").close()));
  const reportBody=()=>`${$("reportText").value.trim()}\n\n---\nPage : ${location.origin+location.pathname}\nNavigateur : ${navigator.userAgent}\nErreurs : ${errors.join(" | ")||"aucune"}`;
  $("reportForm").addEventListener("submit",e=>{e.preventDefault();const q=new URLSearchParams({title:$("reportTitle").value.trim(),body:reportBody()});window.open("https://github.com/eliessem/Of-Course/issues/new?"+q,"_blank","noopener");});
  $("copyReportBtn").onclick=async()=>{if(!$("reportForm").reportValidity())return;try{await navigator.clipboard.writeText($("reportTitle").value.trim()+"\n\n"+reportBody());toast("Rapport copié.");}catch(e){toast("Copie impossible sur ce navigateur.");}};
  $("clearReportBtn").onclick=()=>{$("reportForm").reset();switchTab("inventory");};
  // Partage en .txt : les navigateurs refusent souvent de partager un fichier .json.
  $("shareBtn").onclick=async()=>{
    const file=new File([JSON.stringify(state,null,2)],`of-course-${today()}.txt`,{type:"text/plain"});
    if(!navigator.canShare?.({files:[file]})){$("exportBtn").click();toast("Partage indisponible ici : sauvegarde téléchargée, envoie ce fichier.");return;}
    try{await navigator.share({files:[file],title:"Sauvegarde Of Course"});}catch(e){if(e.name!=="AbortError")toast("Le partage a échoué.");}
  };
  $("importBtn").onclick=()=>$("importFile").click();
  $("importFile").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    try{
      const s=JSON.parse(await file.text());
      const ok=Array.isArray(s.products)&&s.products.every(p=>p&&p.id&&typeof p.name==="string")&&Array.isArray(s.lists)&&s.lists.length&&s.lists.every(l=>l&&Array.isArray(l.items))&&Array.isArray(s.recipes)&&s.recipes.every(r=>r&&Array.isArray(r.productIds));
      if(!ok)throw new Error();
      if(!confirm("Remplacer tes données actuelles par cette sauvegarde ?"))return;
      state=s;save();toast("Sauvegarde importée.");
    }catch(err){toast("Ce fichier n’est pas une sauvegarde Of Course valide.");}
  };
  async function findProducts(term){
    let list;
    if(/^\d{8,14}$/.test(term)){
      const res=await fetch(`https://world.openfoodfacts.org/api/v2/product/${term}.json?fields=code,product_name,product_name_fr,brands,image_front_small_url,image_front_url,image_url,categories`);
      if(res.status===404)return [];
      if(!res.ok)throw new Error("api");
      const data=await res.json();list=data.status===1?[data.product]:[];
    }else{
      list=cache.get(term);
      if(!list){list=await fetchSearch(term);cache.set(term,list);}
    }
    return list.map(p=>({name:p.product_name_fr||p.product_name,brand:brandOf(p),barcode:p.code||"",image:imageOf(p),category:categoryFor({categories:[].concat(p.categories||[]).join(",")})})).filter(p=>p.name);
  }
  // Recherche par nom ou code-barres, réutilisée dans les trois écrans d'ajout.
  function picker(hostId,onPick,manual=false){
    const host=$(hostId);let timer,run=0,found=[];
    host.innerHTML='<div class="picker-bar"><input type="search" enterkeyhint="search" placeholder="Nom ou code-barres" aria-label="Chercher un produit par nom ou code-barres"><button type="button" class="secondary-btn" data-scan aria-label="Scanner un code-barres">▦ Scanner</button></div><p class="hint" role="status"></p><div class="picker-results"></div><button type="button" class="secondary-btn hidden" data-manual></button>';
    const input=host.querySelector("input"),status=host.querySelector("p"),box=host.querySelector(".picker-results");
    const own=host.querySelector("[data-manual]");
    const reset=()=>{own.classList.add("hidden");clearTimeout(timer);run++;input.value="";status.textContent="";box.innerHTML="";};
    async function search(){
      clearTimeout(timer);const term=input.value.trim().toLocaleLowerCase("fr"),id=++run;box.innerHTML="";
      if(term.length<3){status.textContent="Saisis au moins 3 caractères.";return;}
      status.textContent="Recherche en cours…";
      try{
        const list=await findProducts(term);if(id!==run)return;found=list;
        status.textContent=list.length?"Touche un produit pour le choisir.":"Aucun résultat.";
        box.innerHTML=list.map((p,i)=>`<button type="button" class="picker-item" data-i="${i}">${p.image?`<img src="${esc(p.image)}" alt="">`:`<span>${EMOJI[p.category]||"🛒"}</span>`}<span>${esc(p.name)}<small>${esc(p.brand)}</small></span></button>`).join("");
      }catch(e){if(id===run)status.textContent=e.message==="limit"?"Trop de recherches. Réessaie dans une minute.":"Open Food Facts ne répond pas. Réessaie dans un instant.";}
    }
    input.addEventListener("input",()=>{
      const name=input.value.trim();own.textContent=`＋ Ajouter « ${name} » à la main`;own.classList.toggle("hidden",!manual||name.length<2||/^\d+$/.test(name));
      clearTimeout(timer);if(input.value.trim().length>=3)timer=setTimeout(search,900);});
    input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();search();}});
    own.onclick=()=>{const name=input.value.trim().slice(0,90);reset();onPick({name,category:"Autre",image:"",brand:"",barcode:""});};
    host.querySelector("[data-scan]").onclick=()=>startScanner(code=>{input.value=String(code).replace(/\D/g,"");search();});
    box.addEventListener("click",e=>{const b=e.target.closest("[data-i]");if(!b)return;const p=found[Number(b.dataset.i)];reset();onPick(p);});
    return reset;
  }
  // Réutilise le produit s'il existe déjà (sans toucher à son stock), sinon le crée « à acheter ».
  const ensureProduct=p=>state.products.find(x=>p.barcode?x.barcode===p.barcode:x.name.toLocaleLowerCase("fr")===p.name.toLocaleLowerCase("fr"))||addProduct({...p,inStock:false});
  const resetProductPicker=picker("productPicker",p=>{picked=p;$("productName").value=p.name.slice(0,90);$("productCategory").value=p.category;$("productImage").value=p.image;});
  const resetShoppingPicker=picker("shoppingPicker",p=>addToList(ensureProduct(p).id),true);
  const resetRecipePicker=picker("recipePicker",p=>{
    const sel=$("recipeIngredients"),chosen=Array.from(sel.selectedOptions).map(o=>o.value),id=ensureProduct(p).id;
    Array.from(sel.options).forEach(o=>o.selected=o.value===id||chosen.includes(o.value));
    renderIngredients();toast("Ingrédient ajouté.");
  },true);
  // Point d'entrée pour la synchronisation (sync.js).
  window.OfCourse={get:()=>state,apply(next){
    const open=$("recipeDialog").open,chosen=Array.from($("recipeIngredients").selectedOptions,o=>o.value);
    state=next;localStorage.setItem(KEY,JSON.stringify(state));renderAll();fillImages();
    if(open){Array.from($("recipeIngredients").options).forEach(o=>o.selected=chosen.includes(o.value));renderIngredients();}
  }};
  const root=document.documentElement,dark=matchMedia("(prefers-color-scheme: dark)");
  function setTheme(t){
    root.dataset.theme=t;const label=t==="dark"?"Passer en mode clair":"Passer en mode sombre";
    $("themeBtn").textContent=t==="dark"?"☀️":"🌙";$("themeBtn").title=label;$("themeBtn").setAttribute("aria-label",label);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",t==="dark"?"#242027":"#f6a66b");
  }
  setTheme(root.dataset.theme||"light");
  $("themeBtn").onclick=()=>{const t=root.dataset.theme==="dark"?"light":"dark";localStorage.setItem("of-course-theme",t);setTheme(t);};
  dark.addEventListener?.("change",e=>{if(!localStorage.getItem("of-course-theme"))setTheme(e.matches?"dark":"light");});
  const setSize=v=>{document.documentElement.dataset.size=v;$("cardSize").value=v;};
  setSize(localStorage.getItem("of-course-size")||"medium");
  $("cardSize").onchange=e=>{localStorage.setItem("of-course-size",e.target.value);setSize(e.target.value);};
  // Photos libres de droit (Wikipédia / Wikimedia Commons) pour les fruits et légumes sans image.
  const WIKI={"Abricot":"Abricot","Avocat":"Avocat (fruit)","Citron vert":"Lime (fruit)","Grenade":"Grenade (fruit)","Kaki":"Kaki (fruit)","Mûre":"Mûre (fruit de la ronce)","Orange":"Orange (fruit)","Pêche":"Pêche (fruit)","Raisin blanc":"Raisin","Raisin noir":"Raisin","Champignon de Paris":"Agaricus bisporus","Cèpe":"Cèpe de Bordeaux","Pleurote":"Pleurote en huître","Shiitake":"Shiitaké","Chou kale":"Chou frisé","Romaine":"Laitue romaine","Batavia":"Batavia (laitue)","Feuille de chêne":"Feuille de chêne (laitue)","Frisée":"Chicorée frisée","Roquette":"Roquette cultivée","Oignon jaune":"Oignon","Oignon nouveau":"Ciboule","Poivron rouge":"Poivron","Poivron vert":"Poivron","Poivron jaune":"Poivron","Persil frais":"Persil","Coriandre fraîche":"Coriandre","Basilic frais":"Basilic (plante)","Menthe fraîche":"Menthe","Soja (pousses)":"Germe de soja","Cornichon frais":"Cornichon","Courgettes":"Courgette"};
  const tried=new Set();
  async function fillImages(){
    const todo=state.products.filter(p=>!p.image&&!p.barcode&&p.category==="Fruits et légumes"&&!tried.has(p.id));
    if(!todo.length)return;
    todo.forEach(p=>tried.add(p.id));
    const titleOf=p=>WIKI[p.name]||p.name,found={};
    try{
      const titles=[...new Set(todo.map(titleOf))];
      for(let i=0;i<titles.length;i+=50){
        const batch=titles.slice(i,i+50);
        const q=new URLSearchParams({action:"query",format:"json",formatversion:"2",origin:"*",redirects:"1",prop:"pageimages",piprop:"thumbnail",pithumbsize:"400",pilicense:"free",pilimit:"50",titles:batch.join("|")});
        const data=(await (await fetch("https://fr.wikipedia.org/w/api.php?"+q)).json()).query;
        const moved=Object.fromEntries([...(data.normalized||[]),...(data.redirects||[])].map(r=>[r.from,r.to]));
        const pages=Object.fromEntries(data.pages.map(p=>[p.title,p.thumbnail?.source]));
        batch.forEach(t=>{let x=t;for(let n=0;n<3&&moved[x];n++)x=moved[x];if(pages[x])found[t]=pages[x];});
      }
    }catch(e){todo.forEach(p=>tried.delete(p.id));logError("Photos : "+e.message);return;}
    let changed=false;
    todo.forEach(({id})=>{const p=productById(id);if(p&&!p.image&&found[titleOf(p)]){p.image=found[titleOf(p)];changed=true;}});
    if(changed)save();
  }
  window.addEventListener("ofc-save",fillImages);
  // Une seule fenêtre pour : cocher des éléments, choisir ou créer une liste, la nommer.
  let confirmAsk;
  function ask({title,ok,items,target,name,onOk}){
    $("askTitle").textContent=title;$("askOk").textContent=ok;
    $("askFilter").value="";$("askFilter").classList.toggle("hidden",!items||items.length<8);
    $("askItems").classList.toggle("hidden",!items);
    $("askItems").innerHTML=(items||[]).map(i=>`<label class="ask-item"><input type="checkbox" value="${esc(i.id)}" ${i.checked?"checked":""}><span>${esc(i.label)}</span></label>`).join("");
    $("askTargetBox").classList.toggle("hidden",!target);
    $("askTarget").innerHTML=target?state.lists.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("")+'<option value="">＋ Nouvelle liste</option>':"";
    if(target)$("askTarget").value=target==="new"?"":activeList().id;
    $("askName").value=name||"";
    const showName=()=>$("askNameBox").classList.toggle("hidden",target?!!$("askTarget").value:name===undefined);
    $("askTarget").onchange=showName;showName();
    confirmAsk=()=>{
      const ids=Array.from($("askItems").querySelectorAll("input:checked"),i=>i.value),typed=$("askName").value.trim();
      const getList=()=>{
        let l=state.lists.find(x=>x.id===$("askTarget").value);
        if(!l){l={id:uid(),name:typed||"Mes courses",items:[]};state.lists.push(l);}
        state.activeList=l.id;return l;
      };
      if(onOk(ids,getList,typed)!==false)$("askDialog").close();
    };
    $("askDialog").showModal();
  }
  $("askForm").addEventListener("submit",e=>{e.preventDefault();confirmAsk();});
  $("askFilter").oninput=e=>{const q=e.target.value.toLocaleLowerCase("fr");$("askItems").querySelectorAll(".ask-item").forEach(x=>x.classList.toggle("hidden",!x.textContent.toLocaleLowerCase("fr").includes(q)));};
  function addItem(l,productId,done=false){
    const same=l.items.find(i=>i.productId===productId);
    if(!same)l.items.push({id:uid(),productId,done});else if(!done)same.done=false;
  }
  const missingOf=recipes=>[...new Set(recipes.flatMap(r=>r.productIds))].map(productById).filter(p=>p&&!p.inStock);
  function fillList(getList,products){
    const l=getList();products.forEach(p=>addItem(l,p.id));save();switchTab("shopping");toast(`${products.length} produit(s) dans « ${l.name} ».`);
  }
  function shopRecipes(recipes){
    const missing=missingOf(recipes);
    if(!missing.length){toast("Tous les ingrédients sont déjà en stock !");return;}
    ask({title:`${missing.length} ingrédient(s) manquant(s)`,ok:"Ajouter",target:"new",name:recipes[0].name,onOk:(ids,getList)=>fillList(getList,missing)});
  }
  $("multiRecipeBtn").onclick=()=>{
    if(!state.recipes.length){toast("Crée d’abord une recette.");return;}
    ask({title:"Courses pour plusieurs recettes",ok:"Ajouter les manquants",target:"new",name:"Courses de la semaine",items:state.recipes.map(r=>({id:r.id,label:r.name})),onOk:(ids,getList)=>{
      const missing=missingOf(state.recipes.filter(r=>ids.includes(r.id)));
      if(!ids.length||!missing.length){toast(ids.length?"Rien ne manque pour ces recettes.":"Coche au moins une recette.");return false;}
      fillList(getList,missing);
    }});
  };
  $("fromInventoryBtn").onclick=()=>ask({title:`Ajouter à « ${activeList().name} »`,ok:"Ajouter",items:state.products.map(p=>({id:p.id,label:p.name+(p.inStock?" (en stock)":"")})).sort((x,y)=>x.label.localeCompare(y.label,"fr")),onOk:ids=>{
    if(!ids.length){toast("Coche au moins un produit.");return false;}
    fillList(()=>activeList(),ids.map(productById).filter(Boolean));
  }});
  $("renameListBtn").onclick=()=>ask({title:"Renommer la liste",ok:"Enregistrer",name:activeList().name,onOk:(ids,getList,typed)=>{if(!typed)return false;activeList().name=typed;save();}});
  function removeList(l){
    state.lists=state.lists.filter(x=>x.id!==l.id);
    if(!state.lists.length)state.lists.push({id:uid(),name:"Mes courses",items:[]});
    state.activeList=state.lists[0].id;save();
  }
  $("deleteListBtn").onclick=()=>{const l=activeList();if(confirm(`Supprimer la liste « ${l.name} » ?`)){removeList(l);toast("Liste supprimée.");}};
  $("validateListBtn").onclick=()=>{
    const l=activeList(),left=l.items.filter(i=>!i.done).length;
    if(!l.items.length){toast("La liste est vide.");return;}
    const warn=left?`\n\nAttention : ${left} article(s) non coché(s) resteront « à acheter ».`:"";
    if(confirm(`Valider les courses et supprimer la liste « ${l.name} » ?${warn}`)){removeList(l);toast("Courses validées !");}
  };
  $("mergeListBtn").onclick=()=>{
    if(state.lists.length<2){toast("Il faut au moins deux listes.");return;}
    ask({title:"Fusionner des listes",ok:"Fusionner",target:"active",name:"Liste fusionnée",items:state.lists.map(l=>({id:l.id,label:l.name,checked:l.id===activeList().id})),onOk:(ids,getList)=>{
      const targetId=$("askTarget").value,sources=state.lists.filter(l=>ids.includes(l.id)&&l.id!==targetId);
      if(sources.length+(targetId?1:0)<2){toast("Choisis au moins deux listes différentes.");return false;}
      const target=getList();
      sources.forEach(l=>l.items.forEach(i=>addItem(target,i.productId,i.done)));
      state.lists=state.lists.filter(l=>!sources.includes(l));save();toast(`Listes réunies dans « ${target.name} ».`);
    }});
  };
  const turnCatalog=d=>{showCatalogPage(catalogPage+d);$("catalogStatus").scrollIntoView?.({block:"start"});};
  $("catalogPrev").onclick=()=>turnCatalog(-1);$("catalogNext").onclick=()=>turnCatalog(1);
  renderAll();fillImages();
  if("serviceWorker" in navigator && location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();
