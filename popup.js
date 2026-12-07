// Supabase publishable project settings. Publishable keys are intended for client apps.
const SUPABASE_URL = "https://avxcimrkivmvmtdtoydq.supabase.co";
const SUPABASE_KEY = "sb_publishable_Z78moPNcSZdsmDGx7iECHw_a-NQ9mlT";

const $ = (id) => document.getElementById(id);
let currentUser = null;
let accessToken = null;
let knownIncomingIds = null;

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
  if (session && session.refresh_token && session.expires_at && Date.now() > session.expires_at - 60000) {
    try {
      const refreshed = await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
      session = {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token,
        expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000,
        user: refreshed.user
      };
      await storageSet({ ec_session: session });
    } catch { session = null; }
  }
  if (!session || !session.access_token) {
    const data = await authRequest("signup", { data: {} });
    if (!data.access_token || !data.user) throw new Error("Supabase did not return a session. Check anonymous sign-ins.");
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
    headers: { ...headers(), ...(options.prefer ? { "Prefer": options.prefer } : {}) },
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
    return url.protocol === "https:" && (url.hostname === "chromewebstore.google.com" || url.hostname === "chrome.google.com");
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
function showNotice(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
}
function hideNotice() { $("notice").hidden = true; }

async function loadProfile() {
  const rows = await api("profiles?select=id,username&id=eq." + encodeURIComponent(currentUser.id));
  if (rows && rows[0]) {
    $("username").value = rows[0].username;
    setStatus("profileStatus", "Signed in as @" + rows[0].username + ".");
  } else setStatus("profileStatus", "Choose a username to create your profile.");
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
    await api("profiles?id=eq." + encodeURIComponent(currentUser.id), { method: "PATCH", body: { username }, prefer: "return=minimal" });
  } else {
    await api("profiles", { method: "POST", body: { id: currentUser.id, username }, prefer: "return=minimal" });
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
    item.append(name, makeButton("Choose", "secondary", () => {
      $("recipient").value = row.username;
      setStatus("sendStatus", "Recipient selected: @" + row.username);
    }));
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
  setStatus("sendStatus", "Request sent. It will reach @" + matches[0].username + " after you approve it below.");
  await loadSent();
}

async function loadSent() {
  const rows = await api("extension_links?select=id,recipient_id,title,url,status,sender_approved,created_at&sender_id=eq." +
    encodeURIComponent(currentUser.id) + "&order=created_at.desc&limit=30");
  const ids = [...new Set(rows.map((row) => row.recipient_id))];
  const names = {};
  if (ids.length) {
    const list = ids.map((id) => '"' + id + '"').join(",");
    const profiles = await api("profiles?select=id,username&id=in.(" + encodeURIComponent(list) + ")");
    profiles.forEach((p) => { names[p.id] = p.username; });
  }
  const target = $("sent");
  target.replaceChildren();
  if (!rows.length) setStatus("sentStatus", "No outgoing requests yet.");
  else setStatus("sentStatus", rows.length + " outgoing request(s).");
  rows.forEach((row) => {
    const item = document.createElement("div");
    item.className = "result";
    const title = document.createElement("strong");
    title.textContent = row.title;
    const to = document.createElement("div");
    to.className = "muted";
    to.textContent = "To @" + (names[row.recipient_id] || "unknown");
    const state = document.createElement("div");
    state.className = "muted";
    state.textContent = row.status === "pending" ? (row.sender_approved ? "Sender approved · waiting for receiver" : "Waiting for your approval") : "Receiver " + row.status;
    item.append(title, to, state);
    if (row.status === "pending" && !row.sender_approved) {
      item.append(makeButton("Approve and notify receiver", "", async () => {
        await api("extension_links?id=eq." + encodeURIComponent(row.id) + "&sender_id=eq." + encodeURIComponent(currentUser.id), {
          method: "PATCH", body: { sender_approved: true }, prefer: "return=minimal"
        });
        showNotice("Approved! The request is now visible in the receiver's inbox.");
        await loadSent();
      }));
    }
    target.append(item);
  });
}

async function loadInbox(silent = false) {
  const rows = await api("extension_links?select=id,sender_id,title,url,status,created_at&recipient_id=eq." +
    encodeURIComponent(currentUser.id) + "&sender_approved=eq.true&status=eq.pending&order=created_at.desc");
  const idsNow = new Set(rows.map((row) => row.id));
  if (knownIncomingIds !== null) {
    const newCount = rows.filter((row) => !knownIncomingIds.has(row.id)).length;
    if (newCount > 0 && silent) showNotice("You have " + newCount + " new approved extension request(s)!");
  }
  knownIncomingIds = idsNow;
  const senderIds = [...new Set(rows.map((row) => row.sender_id))];
  const names = {};
  if (senderIds.length) {
    const list = senderIds.map((id) => '"' + id + '"').join(",");
    const profiles = await api("profiles?select=id,username&id=in.(" + encodeURIComponent(list) + ")");
    profiles.forEach((p) => { names[p.id] = p.username; });
  }
  const target = $("inbox");
  target.replaceChildren();
  if (!rows.length) setStatus("inboxStatus", "No approved requests waiting for you.");
  else setStatus("inboxStatus", rows.length + " approved request(s) waiting.");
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
    link.textContent = "Preview Chrome Web Store listing";
    const accept = makeButton("Accept and open store", "", async () => {
      await respondToLink(row.id, "accepted", row.url);
    });
    const decline = makeButton("Decline", "secondary", async () => {
      await respondToLink(row.id, "declined");
    });
    item.append(title, sender, link, document.createElement("br"), accept, decline);
    target.append(item);
  });
}
async function respondToLink(id, status, storeUrl) {
  await api("extension_links?id=eq." + encodeURIComponent(id) + "&recipient_id=eq." + encodeURIComponent(currentUser.id), {
    method: "PATCH", body: { status }, prefer: "return=minimal"
  });
  await loadInbox();
  if (status === "accepted" && storeUrl) {
    chrome.tabs.create({ url: storeUrl });
    showNotice("Accepted! Review the listing and choose Add to Chrome if you want it.");
  }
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
$("refreshInbox").addEventListener("click", withError("inboxStatus", () => loadInbox()));
$("refreshSent").addEventListener("click", withError("sentStatus", loadSent));

(async function init() {
  try {
    await ensureSession();
    $("connection").textContent = "Connected";
    await loadProfile();
    await Promise.all([loadSent(), loadInbox()]);
    // The popup displays an in-app notice when newly approved requests arrive while it is open.
    setInterval(() => loadInbox(true).catch((error) => setStatus("inboxStatus", error.message)), 15000);
  } catch (error) {
    $("connection").textContent = "Not connected";
    setStatus("profileStatus", error.message || "Could not connect to Supabase.");
  }
})();