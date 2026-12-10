import { categories, projects } from "./projects.mjs";

const pages = document.querySelector('meta[name="board-api"]');
const boardApi = pages?.content || "/api/board";
let browserId;
if (pages?.content) {
  const key = `capstone-club:${boardApi}:voter`;
  try {
    const storedId = localStorage.getItem(key) ?? crypto.randomUUID();
    localStorage.setItem(key, storedId);
    browserId = storedId;
  } catch {
    // Keep the board readable when browser storage is unavailable.
  }
}
const apiHeaders = browserId ? {"X-Capstone-Voter": browserId} : {};
const projector = new URLSearchParams(location.search).get("view") === "projector";
const grid = document.querySelector("#project-grid");
const filters = document.querySelector("#filters");
const clearChoice = document.querySelector("#clear-choice");
const choiceLine = document.querySelector("#choice-line");
const signIn = document.querySelector("#signin");
const connection = document.querySelector("#connection");
const connectionLabel = document.querySelector("#connection-label");
const total = document.querySelector("#hero-total");
const notice = document.querySelector("#notice");
const chooserHint = pages ? "One choice per browser. You can switch projects anytime." : "One choice per student. You can switch projects anytime.";
const skin = ["#e5a06a", "#a86645", "#fad79f", "#825036", "#d48973", "#f2ba96"];
const hair = ["#24243b", "#422e2a", "#8c3e36", "#212c31", "#47325a", "#936641"];
const shirts = ["#dafe63", "#bb9ef4", "#faa47f", "#89dfee", "#fa92ba", "#f4cc65"];
let selected = null;
let connected = false;
let authRequired = false;
let filter = -1;
let busy = false;
let revision = 0;

function makePerson(index, scale = 1) {
  const person = document.createElement("span");
  const style = person.style;
  person.className = `person haircut-${index % 4}`;
  style.setProperty("--skin", skin[(index * 5 + 2) % skin.length]);
  style.setProperty("--hair", hair[(index * 7 + 1) % hair.length]);
  style.setProperty("--shirt", shirts[(index * 5) % shirts.length]);
  style.setProperty("--tilt", `${(index * 7 % 19) - 9}deg`);
  style.setProperty("--person-scale", scale);
  person.innerHTML = '<span class="person-body"></span><span class="person-head"><span class="person-hair"></span><span class="person-face"></span></span>';
  return person;
}

const heroPeople = document.querySelector("#hero-people");
[3.4, 3.85, 4.4, 3.6, 3.1].forEach((scale, index) => heroPeople.append(makePerson(index, scale)));

if (projector) {
  document.body.classList.add("projector");
  const toggle = document.querySelector("#view-toggle");
  toggle.href = "./";
  toggle.textContent = "Student view";
}

const cards = new Map(projects.map((project, index) => {
  const card = document.createElement("article");
  card.className = "project-card";
  card.style.setProperty("--art-bg", project.color);
  card.innerHTML = `
    <div class="project-art">
      <img src="./art/${project.id}.webp" alt="" ${index > 5 ? 'loading="lazy"' : ""} width="440" height="280">
      <span class="category group-${project.group}">${categories[project.group]}</span>
    </div>
    <div class="project-copy">
      <h3>${project.name}</h3>
      <p>${project.description}</p>
      <div class="crowd-box">
        <span class="count">— students</span>
        <div class="crowd" aria-hidden="true"></div>
      </div>
      <button type="button" class="pick" aria-label="Join ${project.name}" aria-pressed="false" disabled>Join project</button>
    </div>`;
  const button = card.querySelector("button");
  button.addEventListener("click", () => choose(project.id));
  grid.append(card);
  return [project.id, {card, button, crowd: card.querySelector(".crowd"), count: card.querySelector(".count"), size: null}];
}));

const filterButtons = ["All projects", ...categories].map((category, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "filter";
  button.textContent = category;
  button.setAttribute("aria-pressed", String(index === 0));
  button.addEventListener("click", () => {
    filter = index - 1;
    filterButtons.forEach((option, optionIndex) => option.setAttribute("aria-pressed", String(optionIndex === index)));
    projects.forEach(project => { cards.get(project.id).card.hidden = filter !== -1 && project.group !== filter; });
  });
  filters.append(button);
  return button;
});

function renderControls() {
  const project = projects.find(item => item.id === selected);
  if (!projector) {
    choiceLine.textContent = project ? `Your project · ${project.name}` : chooserHint;
    clearChoice.hidden = !project;
    clearChoice.disabled = busy || !connected;
    signIn.hidden = Boolean(pages) || !authRequired;
    if (pages?.content && !browserId) choiceLine.textContent = "Allow browser storage to join a project.";
  } else {
    choiceLine.textContent = "Team sizes update automatically as students join or switch projects.";
  }

  projects.forEach(({id, name}) => {
    const {card, button} = cards.get(id);
    const isSelected = id === selected && !projector;
    card.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
    button.disabled = !connected || busy || isSelected || Boolean(pages && !browserId);
    button.textContent = isSelected ? "✓  Your project" : selected ? "Switch to this project" : "Join project";
    button.setAttribute("aria-label", isSelected ? `${name}, your project` : selected ? `Switch to ${name}` : `Join ${name}`);
  });
}

function showBoard(data) {
  selected = data.mine;
  let sum = 0;
  for (const {id} of projects) {
    const project = cards.get(id);
    const size = data.counts[id] ?? 0;
    sum += size;
    if (size === project.size) continue;
    project.size = size;
    project.count.textContent = `${size} ${size === 1 ? "student" : "students"}`;
    // Preserve existing people so only arrivals animate.
    while (project.crowd.children.length > size) project.crowd.lastElementChild.remove();
    while (project.crowd.children.length < size) project.crowd.append(makePerson(id + project.crowd.children.length));
  }
  total.textContent = `${sum} ${sum === 1 ? "student" : "students"} joined`;
  setConnection(true, "Live board");
}

function setConnection(isConnected, label) {
  connected = isConnected;
  connection.classList.toggle("online", isConnected);
  connectionLabel.textContent = label;
  renderControls();
}

async function readResponse(response) {
  try {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The board is temporarily unavailable.");
    return data;
  } catch (error) {
    if (!response.ok && error instanceof SyntaxError) throw new Error("The board is temporarily unavailable.");
    throw error;
  }
}

let polling = false;
async function refresh() {
  if (pages && !pages.content) {
    setConnection(false, "Voting backend not configured");
    return;
  }
  if (busy || polling || authRequired || document.hidden) return;
  polling = true;
  const requestRevision = revision;
  try {
    const response = await fetch(boardApi, {cache: "no-store", headers: apiHeaders, signal: AbortSignal.timeout(5000)});
    if (requestRevision !== revision) return;
    if (response.status === 401 || response.status === 403) {
      authRequired = true;
      setConnection(false, "Sign-in required");
      return;
    }
    const data = await readResponse(response);
    if (requestRevision === revision) showBoard(data);
  } catch {
    if (requestRevision === revision) setConnection(false, "Reconnecting");
  } finally {
    polling = false;
  }
}

async function choose(projectId) {
  if (busy || !connected || projector || (pages && !browserId)) return;
  busy = true;
  revision++;
  notice.hidden = true;
  renderControls();
  try {
    const response = await fetch(boardApi, {
      method: "PUT",
      headers: {...apiHeaders, "Content-Type": "application/json"},
      body: JSON.stringify({projectId}),
      signal: AbortSignal.timeout(6500),
    });
    const data = await readResponse(response);
    showBoard(data);
    notice.textContent = selected === null ? "You left your project. You can join another anytime." : `You joined ${projects.find(project => project.id === selected).name}.`;
  } catch (error) {
    notice.textContent = error.name === "TimeoutError" ? "The request timed out. Check your choice and try again if needed." : error.message;
  } finally {
    notice.hidden = false;
    busy = false;
    renderControls();
  }
}

clearChoice.addEventListener("click", () => choose(null));
document.addEventListener("visibilitychange", refresh);
window.addEventListener("focus", refresh);
refresh();
setInterval(refresh, 2200);
