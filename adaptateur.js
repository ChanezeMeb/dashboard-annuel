// Relie la page à Supabase. La page récupère ses trois services — base, photos et
// telechargement — via window.monApp.service(). Tout reste entre le navigateur et Supabase.
{
  const C = window.CONFIG || {}, pret = /^https?:\/\//.test(C.url || '') && !/TON-PROJET/.test(C.url) && !/^TA-CLE/.test(C.cle || 'TA-CLE');
  const secrete = /^sb_secret_/.test(C.cle || '') || (() => { try { return JSON.parse(atob(C.cle.split('.')[1])).role === 'service_role' } catch { return false } })();
  const sb = pret && !secrete ? supabase.createClient(C.url, C.cle) : null;

  // ---- écran de connexion
  document.head.insertAdjacentHTML('beforeend', `<style>
#porte{position:fixed;inset:0;z-index:20;background:var(--rose);display:grid;place-items:center;padding:16px;overflow:auto}
#porte form{background:var(--card);border-radius:24px;padding:24px;width:100%;max-width:400px;display:grid;gap:12px}
#porte label{font-weight:600;display:grid;gap:6px}#porte input{min-height:44px;padding:10px 12px;border:1.5px solid var(--line);border-radius:14px;background:var(--champ);width:100%}
#porte p{margin:0}</style>`);
  const porte = document.createElement('div'); porte.id = 'porte'; porte.hidden = true;
  porte.innerHTML = `<form><h2>Mon année</h2><label>E-mail<input id="p-mail" type="email" autocomplete="username" required></label>
<label>Mot de passe<input id="p-mdp" type="password" autocomplete="current-password" required></label><button class="b">Entrer</button><p role="alert"></p></form>`;
  document.body.prepend(porte);
  const dire = t => porte.querySelector('p').textContent = t;
  let entrer, uid = null;
  const connecte = new Promise(r => entrer = r);
  const ouvrir = s => {
    uid = s.user.id; porte.hidden = true; entrer();
    if (!document.getElementById('sortir')) {
      const b = document.createElement('button'); b.id = 'sortir'; b.className = 'b c'; b.textContent = 'Se déconnecter';
      b.onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload() };
      document.querySelector('footer .row').append(b);
    }
  };
  porte.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); e.stopPropagation(); if (!sb) return; dire('Connexion…');
    const { data, error } = await sb.auth.signInWithPassword({ email: document.getElementById('p-mail').value.trim(), password: document.getElementById('p-mdp').value });
    if (error) return dire(error.status === 400 ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible. Vérifie ta connexion, ou que ton projet Supabase n’est pas en pause.');
    dire(''); document.getElementById('p-mdp').value = ''; ouvrir(data.session);
  });
  if (!sb) { porte.hidden = false; porte.querySelectorAll('label,button').forEach(x => x.hidden = true); dire(secrete ? 'La clé de config.js est secrète : remplace-la par la clé « publishable », et régénère la clé secrète dans Supabase si elle a été mise en ligne.' : 'Presque prêt : remplis config.js avec l’adresse et la clé de ton projet Supabase (voir LISEZMOI.md).') }
  else sb.auth.getSession().then(({ data }) => { if (data.session) ouvrir(data.session); else porte.hidden = false });

  // ---- base de données
  const ecoutes = new Set(), dates = new Map();
  const verif = ({ data, error }) => { if (error) throw error; return data };
  const lire = async (col, w, id) => {
    const l = [];
    for (let i = 0; ; i += 1000) {
      let q = sb.from('docs').select('id,data,updated_at').eq('col', col);
      if (w) q = q.eq('data->>' + w[0], w[1]);
      if (id) q = q.eq('id', id);
      const p = verif(await q.order('id').range(i, i + 999)); l.push(...p); if (p.length < 1000) return l;
    }
  };
  const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data, metadata: { fromCache: false, hasPendingWrites: false } });
  const emet = e => { if (e.pret && ecoutes.has(e)) e.next(e.id ? snap(e.id, e.m.get(e.id)) : { docs: [...e.m].map(([i, d]) => snap(i, d)), metadata: { fromCache: false } }) };
  // une date plus ancienne que la dernière connue est l'écho d'une écriture déjà dépassée
  const recu = (col, id, data, date) => {
    const k = col + '/' + id, t = Date.parse(date);
    if (data !== undefined) { if (t < (dates.get(k) || 0)) return; dates.set(k, t) } else dates.set(k, (dates.get(k) || 0) + 1);
    for (const e of ecoutes) {
      if (e.col !== col || (e.id && e.id !== id)) continue;
      e.version++;
      const va = data !== undefined && (!e.w || data[e.w[0]] === e.w[1]);
      if (va) e.m.set(id, data); else if (!e.m.delete(id)) continue;
      emet(e);
    }
  };
  const charger = async e => {
    for (let n = 0; ecoutes.has(e); n++) {
      const v = e.version;
      try {
        const l = await lire(e.col, e.w, e.id);
        if (v !== e.version && n < 5) continue; // une écriture est passée pendant la lecture
        e.m = new Map(l.map(x => [x.id, x.data])); l.forEach(x => dates.set(e.col + '/' + x.id, Date.parse(x.updated_at)));
        e.pret = true; return emet(e);
      } catch { if (e.pret) return; await new Promise(r => setTimeout(r, Math.min(30000, 2000 * 2 ** n))) }
    }
  };
  const suivre = (o, next) => { const e = { ...o, next, m: new Map(), version: 0, pret: false }; ecoutes.add(e); charger(e); return () => ecoutes.delete(e) };
  const requete = (col, w) => ({
    where: (c, _, v) => requete(col, [c, v]),
    get: async () => ({ docs: (await lire(col, w)).map(x => snap(x.id, x.data)), metadata: { fromCache: false } }),
    onSnapshot: next => suivre({ col, w }, next)
  });
  const doc = chemin => {
    const [col, id] = chemin.split('/');
    return {
      async set(data) { const r = verif(await sb.from('docs').upsert({ user_id: uid, col, id, data }).select('updated_at').single()); recu(col, id, data, r.updated_at) },
      async update(patch) {
        const date = verif(await sb.rpc('maj_doc', { p_col: col, p_id: id, p_data: patch })); if (!date) throw { code: 'invalid_argument', message: 'document absent' };
        const [x] = await lire(col, null, id); if (x) recu(col, id, x.data, x.updated_at)
      },
      async delete() { verif(await sb.from('docs').delete().eq('user_id', uid).eq('col', col).eq('id', id)); recu(col, id) },
      onSnapshot: next => suivre({ col, id }, next)
    }
  };
  const db = { doc, collection: c => requete(c) };
  const relire = () => { if (uid && !document.hidden) ecoutes.forEach(charger) };
  if (sb) connecte.then(() => {
    sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
      if (p.eventType === 'DELETE') { if (p.old.user_id === uid) ecoutes.forEach(e => e.col === p.old.col && charger(e)) }
      else recu(p.new.col, p.new.id, p.new.data, p.new.updated_at)
    }).subscribe(s => s === 'SUBSCRIBED' && relire());
    document.addEventListener('visibilitychange', relire); addEventListener('online', relire);
  });

  // ---- photos et sauvegarde
  const liens = new Map(), photos = () => sb.storage.from('photos');
  window.photoURL = async id => {
    const c = liens.get(id); if (c && c.fin > Date.now()) return c.url;
    const { signedUrl: url } = verif(await photos().createSignedUrl(id, 86400)); liens.set(id, { url, fin: Date.now() + 8e7 }); return url
  };
  const assets = {
    async upload(b) { const id = uid + '/' + crypto.getRandomValues(new Uint32Array(3)).join('-') + '.jpg'; verif(await photos().upload(id, b, { contentType: b.type })); return { id } },
    async delete(id) { verif(await photos().remove([id])) }
  };
  const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) } };
  window.monApp = { service: async nom => { await connecte; return { base: db, photos: assets, telechargement: downloads }[nom] || null } };
}
