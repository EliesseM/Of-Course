// Synchronisation à deux via Firebase (connexion Google + Firestore).
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, collection, doc, writeBatch, onSnapshot, getDocsFromServer } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyAxqodoq40ye0Pff9TAL0JX_WJgto7X3Yw",
  authDomain: "of-course-data.firebaseapp.com",
  projectId: "of-course-data",
  storageBucket: "of-course-data.firebasestorage.app",
  messagingSenderId: "932148979021",
  appId: "1:932148979021:web:dda25c3d6761194c2e0304"
});
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache() });
const col = collection(db, "households", "maison", "data");
const BASE = "of-course-sync-base"; // dernier état commun connu
const app_ = window.OfCourse;
const button = document.getElementById("syncBtn");
const say = m => { const t = document.getElementById("toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 4000); };
let stop = null, ready = false;

const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
const readBase = () => { try { return JSON.parse(localStorage.getItem(BASE)); } catch (e) { return null; } };
const writeBase = docs => localStorage.setItem(BASE, JSON.stringify(docs));
const key = (...parts) => parts.map(encodeURIComponent).join("~");

// Un document par produit, liste, article et recette : deux modifications différentes ne s'écrasent pas.
function flatten(s) {
  const docs = {};
  s.products.forEach(p => docs[key("p", p.id)] = { type: "p", data: p });
  s.recipes.forEach(r => docs[key("r", r.id)] = { type: "r", data: r });
  s.lists.forEach(l => {
    docs[key("l", l.id)] = { type: "l", data: { id: l.id, name: l.name } };
    l.items.forEach(i => docs[key("i", l.id, i.id)] = { type: "i", list: l.id, data: i });
  });
  return JSON.parse(JSON.stringify(docs));
}
// Reconstruit l'état en gardant l'ordre affiché sur cet appareil.
function build(docs, current) {
  const pick = (type, old) => {
    const found = new Map(Object.values(docs).filter(d => d.type === type).map(d => [d.data.id, d]));
    const out = [];
    old.forEach(x => { if (found.has(x.id)) { out.push(found.get(x.id).data); found.delete(x.id); } });
    return out.concat([...found.values()].map(d => d.data));
  };
  const lists = pick("l", current.lists).map(l => {
    const mine = Object.fromEntries(Object.entries(docs).filter(([, d]) => d.type === "i" && d.list === l.id));
    return { ...l, items: pick("i", current.lists.find(x => x.id === l.id)?.items || []).filter(i => mine[key("i", l.id, i.id)]) };
  });
  if (!lists.length) lists.push({ id: "principale", name: "Mes courses", items: [] });
  return { ...current, products: pick("p", current.products), recipes: pick("r", current.recipes), lists, activeList: lists.some(l => l.id === current.activeList) ? current.activeList : lists[0].id };
}
function send(before, after) {
  const ops = [];
  Object.keys(after).forEach(k => { if (stable(before[k]) !== stable(after[k])) ops.push([k, after[k]]); });
  Object.keys(before).forEach(k => { if (!after[k]) ops.push([k, null]); });
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach(([k, v]) => v ? batch.set(doc(col, k), v) : batch.delete(doc(col, k)));
    batch.commit().catch(() => say("La synchronisation a été refusée."));
  }
}
function push() {
  if (!ready) return;
  const next = flatten(app_.get());
  send(readBase() || {}, next);
  writeBase(next);
}
// Premier branchement : on réunit les données de l'appareil et les données partagées, sans doublons.
function merge(remote, local) {
  const out = build(remote, { products: [], recipes: [], lists: [], activeList: null });
  if (!Object.keys(remote).length) return local;
  const same = (a, b) => a.trim().toLocaleLowerCase("fr") === b.trim().toLocaleLowerCase("fr");
  const ids = {};
  local.products.forEach(p => {
    const twin = out.products.find(x => p.barcode ? x.barcode === p.barcode : same(x.name, p.name));
    if (twin) ids[p.id] = twin.id; else out.products.push(p);
  });
  const map = id => ids[id] || id;
  local.lists.forEach(l => {
    let target = out.lists.find(x => same(x.name, l.name));
    if (!target) { target = { id: l.id, name: l.name, items: [] }; out.lists.push(target); }
    l.items.forEach(i => { if (!target.items.some(x => x.productId === map(i.productId) && x.done === i.done)) target.items.push({ ...i, productId: map(i.productId) }); });
  });
  local.recipes.forEach(r => { if (!out.recipes.some(x => same(x.name, r.name))) out.recipes.push({ ...r, productIds: r.productIds.map(map) }); });
  out.activeList = out.lists[0].id;
  return out;
}
const docsOf = snap => Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));

async function start() {
  if (!readBase()) {
    const remote = docsOf(await getDocsFromServer(col));
    const merged = merge(remote, app_.get());
    app_.apply(merged);
    writeBase(remote);
  }
  ready = true;
  push(); // envoie ce qui a changé hors connexion
  stop = onSnapshot(col, snap => {
    if (snap.empty && snap.metadata.fromCache) return;
    const docs = docsOf(snap);
    writeBase(docs);
    app_.apply(build(docs, app_.get()));
  }, () => say("Accès refusé : vérifie ton compte et les règles Firestore."));
}

window.addEventListener("ofc-save", push);
button.onclick = async () => {
  try {
    if (!auth.currentUser) await signInWithPopup(auth, new GoogleAuthProvider());
    else if (confirm(`Connecté avec ${auth.currentUser.email}. Se déconnecter ?`)) await signOut(auth);
  } catch (e) { say("Connexion impossible : " + (e.code || e.message)); }
};
onAuthStateChanged(auth, user => {
  stop?.(); stop = null; ready = false;
  button.textContent = user ? "✅" : "☁️";
  if (user) start().catch(() => say("Synchronisation impossible : vérifie la connexion, ton adresse et les règles."));
});
button.hidden = false;
