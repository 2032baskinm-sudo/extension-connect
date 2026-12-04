const usernameInput = document.getElementById("username");
const profileStatus = document.getElementById("profileStatus");
const linkTitleInput = document.getElementById("linkTitle");
const linkUrlInput = document.getElementById("linkUrl");
const linkStatus = document.getElementById("linkStatus");
const linkList = document.getElementById("linkList");
const emptyState = document.getElementById("emptyState");
const linkCount = document.getElementById("linkCount");

function getData() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["username", "savedLinks"], (data) => {
      resolve({
        username: data.username || "",
        savedLinks: Array.isArray(data.savedLinks) ? data.savedLinks : []
      });
    });
  });
}

function setData(values) {
  return new Promise((resolve) => chrome.storage.local.set(values, resolve));
}

function validStoreUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "chromewebstore.google.com" ||
       url.hostname === "chrome.google.com");
  } catch {
    return false;
  }
}

async function renderLinks() {
  const { savedLinks } = await getData();
  linkList.replaceChildren();
  emptyState.hidden = savedLinks.length > 0;
  linkCount.textContent = String(savedLinks.length);

  savedLinks.forEach((item, index) => {
    const li = document.createElement("li");
    const title = document.createElement("div");
    title.className = "linkTitle";
    title.textContent = item.title;

    const anchor = document.createElement("a");
    anchor.href = item.url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.textContent = "Open Chrome Web Store page";

    const remove = document.createElement("button");
    remove.className = "remove";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      const data = await getData();
      data.savedLinks.splice(index, 1);
      await setData({ savedLinks: data.savedLinks });
      renderLinks();
    });

    li.append(title, anchor, document.createElement("br"), remove);
    linkList.append(li);
  });
}

document.getElementById("saveUsername").addEventListener("click", async () => {
  const username = usernameInput.value.trim().replace(/^@/, "");
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    profileStatus.textContent = "Use 3–24 letters, numbers, or underscores.";
    return;
  }
  await setData({ username });
  profileStatus.textContent = "Username saved on this device: @" + username;
});

document.getElementById("saveLink").addEventListener("click", async () => {
  const title = linkTitleInput.value.trim();
  const url = linkUrlInput.value.trim();
  if (!title) {
    linkStatus.textContent = "Enter the extension name.";
    return;
  }
  if (!validStoreUrl(url)) {
    linkStatus.textContent = "Enter an official Chrome Web Store HTTPS link.";
    return;
  }
  const data = await getData();
  data.savedLinks.unshift({ title, url });
  await setData({ savedLinks: data.savedLinks });
  linkTitleInput.value = "";
  linkUrlInput.value = "";
  linkStatus.textContent = "Saved on this device.";
  renderLinks();
});

(async function init() {
  const data = await getData();
  usernameInput.value = data.username;
  if (data.username) {
    profileStatus.textContent = "Saved username: @" + data.username + " (this device only)";
  }
  renderLinks();
})();