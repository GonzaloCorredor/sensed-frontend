// ============================================================
//  SENSED — supabase.js
//  Auth + puntuaciones + ranking (Supabase, sin confirmación de email)
// ============================================================

const SUPABASE_URL  = "https://xtphewnkhdnpzpwykgka.supabase.co";
const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0cGhld25raGRucHpwd3lrZ2thIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE0NTA4MzMsImV4cCI6MjEwNzAyNjgzM30.IJgoZf7GnfqeKbg6ElncDpkx6byrkfQpo0CEgLxwMOg";

async function sbRequest(path, opts = {}) {
    const token = opts.token || SUPABASE_ANON;
    const res = await fetch(`${SUPABASE_URL}${path}`, {
        headers: {
            "apikey":        SUPABASE_ANON,
            "Authorization": `Bearer ${token}`,
            "Content-Type":  "application/json",
            "Prefer":        "return=representation",
            ...(opts.headers || {}),
        },
        method:  opts.method  || "GET",
        body:    opts.body    || undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
}

function applyAuthData(user, data) {
    user.token         = data.access_token;
    user.refresh_token = data.refresh_token || user.refresh_token;
    user.expires_at    = data.expires_at || (Math.floor(Date.now() / 1000) + (data.expires_in || 3600));
    return user;
}

function storeSession(user) {
    try { localStorage.setItem("sensed_user", JSON.stringify(user)); } catch {}
}

async function refreshSession(user) {
    if (!user || !user.refresh_token) return false;
    const res = await sbRequest("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: JSON.stringify({ refresh_token: user.refresh_token }),
    });
    if (!res.ok || !res.data?.access_token) return false;
    applyAuthData(user, res.data);
    storeSession(user);
    return true;
}

window.Sensed = {

    async register(username, password) {
        const email = `${username.toLowerCase().replace(/[^a-z0-9]/g,"")}@sensed.es`;
        const authRes = await sbRequest("/auth/v1/signup", {
            method: "POST",
            body: JSON.stringify({ email, password }),
        });
        if (!authRes.ok || authRes.data?.error) {
            const msg = authRes.data?.error?.message || authRes.data?.msg || "Error al registrar";
            if (msg.includes("already") || msg.includes("registered")) {
                return { ok: false, error: "Ese nombre de usuario ya existe." };
            }
            return { ok: false, error: msg };
        }
        const userId = authRes.data?.user?.id || authRes.data?.id;
        if (!userId) return { ok: false, error: "No se pudo crear la cuenta." };

        const user = { id: userId, username, isGuest: false };
        applyAuthData(user, authRes.data);
        await sbRequest("/rest/v1/profiles", {
            method: "POST",
            token: user.token,
            body: JSON.stringify({ id: userId, username }),
        });
        return { ok: true, user };
    },

    async login(username, password) {
        const email = `${username.toLowerCase().replace(/[^a-z0-9]/g,"")}@sensed.es`;
        const authRes = await sbRequest("/auth/v1/token?grant_type=password", {
            method: "POST",
            body: JSON.stringify({ email, password }),
        });
        if (!authRes.ok || authRes.data?.error) {
            return { ok: false, error: "Usuario o contraseña incorrectos." };
        }
        const userId = authRes.data?.user?.id;
        const user = { id: userId, username, isGuest: false };
        applyAuthData(user, authRes.data);
        const profRes = await sbRequest(`/rest/v1/profiles?id=eq.${userId}&select=username`, { token: user.token });
        user.username = profRes.data?.[0]?.username || username;
        return { ok: true, user };
    },

    // true si se guardó; false si no (invitado, sesión caducada, error...)
    async saveScore(user, game, score) {
        if (!user || user.isGuest || !user.token) return false;
        if (user.expires_at && Date.now() / 1000 > user.expires_at - 60) {
            await refreshSession(user);
        }
        const send = () => sbRequest("/rest/v1/scores", {
            method: "POST",
            token: user.token,
            body: JSON.stringify({ user_id: user.id, username: user.username, game, score }),
        });
        let res = await send();
        if (res.status === 401 && await refreshSession(user)) res = await send();
        return res.ok;
    },

    // Mejor puntuación de cada usuario, top N. null = error de carga
    async getTopScores(game, n = 10) {
        const res = await sbRequest(
            `/rest/v1/scores?game=eq.${encodeURIComponent(game)}&select=username,score,created_at&order=score.desc&limit=300`
        );
        if (!res.ok || !Array.isArray(res.data)) return null;
        const best = new Map();
        for (const row of res.data) {
            if (!best.has(row.username)) best.set(row.username, row);
        }
        return [...best.values()].slice(0, n);
    },

    saveSession(user)  { storeSession(user); },
    loadSession()      { try { const s = localStorage.getItem("sensed_user"); return s ? JSON.parse(s) : null; } catch { return null; } },
    clearSession()     { localStorage.removeItem("sensed_user"); },
};
