// Supabase publishable project settings. Publishable keys are intended for client apps;
// database access is protected by the Row Level Security policies in Supabase.
const SUPABASE_URL = "https://avxcimrkivmvmtdtoydq.supabase.co";
const SUPABASE_KEY = "sb_publishable_Z78moPNcSZdsmDGx7iECHw_a-NQ9mlT";

const $ = (id) => document.getElementById(id);
let currentUser = null;
let accessToken = null;

function storageGet(key) {
  return new Promise((resolve) => chrome.storage.local.get(key, resolve));
}
function storageSet(value) {
  return new Promise((resolve, reject) => chrome.storage.local.set(value, () => {
    if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
    else resolve();
  }));
}
function headers(token = accessToken) {
  return {
    "apikey": SUPABASE_KEY,
    "Authorization": "Bearer " + (token || SUPABASE_KEY),
    "Content-Type": "application/json"
  };
}
async function authRequest(path, body) {
  const response = await fetch(SUPABASE_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: headers(SUPABASE_KEY),
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || "Authentication failed (" + response.status + ").");
  return data;
}
async function ensureSession() {
  const saved = await storageGet(["ec_session"]);
  let session = saved.ec_session;

  if (session && session.refresh_token) {
    if (session.expires_at && Date.now() > session.expires_at - 60000) {
      try {
        const refreshed = await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
        session = {
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token,
          expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000,
          user: refreshed.user
        };
        await storageSet({ ec_session: session });
      } catch {
        session = null;
      }
    }
  }

  if (!session || !session.access_token) {
    const data = await authRequest("signup", { data: {} });
    if (!data.access_token || !data.user) {
      throw new Error("Supabase did not return a session. Check that anonymous sign-ins are enabled.");
    }
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      user: data.user
    };
    await storageSet({ ec_session: session });
  }
  accessToken = session.access_token;
  currentUser = session.user;
}

async function api(path, options = {}) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    method: options.method || "GET",
    headers: {
      ...headers(),
      ...(options.prefer ? { "Prefer": options.prefer } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const message = data && (data.message || data.details || data.hint) || "Database request failed (" + response.status + ").";
    throw new Error(message);
  }
  return data;
}

function validStoreUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "chromewebstore.google.com" || url.hostname === "chrome.google.com");
  } catch { return false; }
}
function setStatus(id, message) { $(id).textContent = message; }
function makeButton(label, className, handler) {
  const button = document.createElement("button");
  button.textContent = label;
  if (className) button.className = className;
  button.addEventListener("click", handler);
  return button;
}

async function loadProfile() {
  const rows = await api("profiles?select=id,username&id=eq." + encodeURIComponent(currentUser.id));
  if (rows && rows[0]) {
    $("username").value = rows[0].username;
    setStatus("profileStatus", "Signed in as @" + rows[0].username + ".");
  } else {
    setStatus("profileStatus", "Choose a username to create your profile.");
  }
}
async function saveUsername() {
  const username = $("username").value.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    setStatus("profileStatus", "Use 3–24 letters, numbers, or underscores.");
    return;
  }
  const existing = await api("profiles?select=id&username=eq." + encodeURIComponent(username));
  if (existing.length && existing[0].id !== currentUser.id) {
    setStatus("profileStatus", "That username is already taken. Try another.");
    return;
  }
  const own = await api("profiles?select=id&id=eq." + encodeURIComponent(currentUser.id));
  if (own.length) {
    await api("profiles?id=eq." + encodeURIComponent(currentUser.id), {
      method: "PATCH", body: { username }, prefer: "return=minimal"
    });
  } else {
    await api("profiles", {
      method: "POST", body: { id: currentUser.id, username }, prefer: "return=minimal"
    });
  }
  setStatus("profileStatus", "Your username is @" + username + ".");
}

async function searchUsers() {
  const term = $("searchUsername").value.trim().replace(/^@/, "");
  if (term.length < 2 || !/^[A-Za-z0-9_]+$/.test(term)) {
    setStatus("searchStatus", "Enter at least 2 letters, numbers, or underscores.");
    return;
  }
  const rows = await api("profiles?select=id,username&username=ilike.*" + encodeURIComponent(term) + "*&limit=10");
  const target = $("searchResults");
  target.replaceChildren();
  const others = rows.filter((row) => row.id !== currentUser.id);
  if (!others.length) setStatus("searchStatus", "No matching users found.");
  else setStatus("searchStatus", "Select a username to fill in the recipient field.");
  others.forEach((row) => {
    const item = document.createElement("div");
    item.className = "result";
    const name = document.createElement("strong");
    name.textContent = "@" + row.username;
    const choose = makeButton("Choose", "secondary", () => {
      $("recipient").value = row.username;
      setStatus("sendStatus", "Recipient selected: @" + row.username);
    });
    item.append(name, choose);
    target.append(item);
  });
}

async function sendLink() {
  const recipientName = $("recipient").value.trim().replace(/^@/, "");
  const title = $("linkTitle").value.trim();
  const url = $("linkUrl").value.trim();
  if (!/^[A-Za-z0-9_]{3,24}$/.test(recipientName)) throw new Error("Enter a valid recipient username.");
  if (!title || title.length > 80) throw new Error("Enter an extension name (up to 80 characters).");
  if (!validStoreUrl(url)) throw new Error("Use an official Chrome Web Store HTTPS link.");
  const matches = await api("profiles?select=id,username&username=eq." + encodeURIComponent(recipientName));
  if (!matches.length) throw new Error("That username was not found.");
  if (matches[0].id === currentUser.id) throw new Error("You cannot send a link to yourself.");
  await api("extension_links", {
    method: "POST",
    body: { sender_id: currentUser.id, recipient_id: matches[0].id, title, url },
    prefer: "return=minimal"
  });
  $("linkTitle").value = "";
  $("linkUrl").value = "";
  setStatus("sendStatus", "Link sent to @" + matches[0].username + ".");
}

async function loadInbox() {
  const rows = await api("extension_links?select=id,sender_id,title,url,status,created_at&recipient_id=eq." +
    encodeURIComponent(currentUser.id) + "&status=eq.pending&order=created_at.desc");
  const senderIds = [...new Set(rows.map((row) => row.sender_id))];
  let names = {};
  if (senderIds.length) {
    const inList = senderIds.map((id) => '"' + id + '"').join(",");
    const profiles = await api("profiles?select=id,username&id=in.(" + encodeURIComponent(inList) + ")");
    profiles.forEach((profile) => { names[profile.id] = profile.username; });
  }
  const target = $("inbox");
  target.replaceChildren();
  if (!rows.length) setStatus("inboxStatus", "No pending links right now.");
  else setStatus("inboxStatus", rows.length + " pending link(s).");
  rows.forEach((row) => {
    const item = document.createElement("div");
    item.className = "result";
    const title = document.createElement("strong");
    title.textContent = row.title;
    const sender = document.createElement("div");
    sender.className = "muted";
    sender.textContent = "From @" + (names[row.sender_id] || "unknown");
    const link = document.createElement("a");
    link.href = row.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "View Chrome Web Store page";
    const accept = makeButton("Accept", "", () => respondToLink(row.id, "accepted"));
    const decline = makeButton("Decline", "secondary", () => respondToLink(row.id, "declined"));
    item.append(title, sender, link, document.createElement("br"), accept, decline);
    target.append(item);
  });
}
async function respondToLink(id, status) {
  await api("extension_links?id=eq." + encodeURIComponent(id) + "&recipient_id=eq." + encodeURIComponent(currentUser.id), {
    method: "PATCH", body: { status }, prefer: "return=minimal"
  });
  await loadInbox();
}

function withError(statusId, action) {
  return async () => {
    try { await action(); }
    catch (error) { setStatus(statusId, error.message || "Something went wrong."); }
  };
}

$("saveUsername").addEventListener("click", withError("profileStatus", saveUsername));
$("searchButton").addEventListener("click", withError("searchStatus", searchUsers));
$("sendLink").addEventListener("click", withError("sendStatus", sendLink));
$("refreshInbox").addEventListener("click", withError("inboxStatus", loadInbox));

(async function init() {
  try {
    await ensureSession();
    $("connection").textContent = "Connected";
    await loadProfile();
    await loadInbox();
  } catch (error) {
    $("connection").textContent = "Not connected";
    setStatus("profileStatus", error.message || "Could not connect to Supabase.");
  }
})();