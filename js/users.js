import { database, ref, get, push, set, update } from "./firebaseConfig.js";

const usersRef = ref(database, "users");
const tableBody = document.getElementById("userTableBody");
const userCount = document.getElementById("userCount");
const pageMessage = document.getElementById("userPageMessage");
const modal = document.getElementById("userModal");
const form = document.getElementById("userForm");
const fields = {
  recordId: document.getElementById("userRecordId"),
  username: document.getElementById("userUsername"),
  branch: document.getElementById("userBranch"),
  role: document.getElementById("userRoleSelect"),
  password: document.getElementById("userPassword")
};
let users = [];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function showMessage(message, isError = false) {
  pageMessage.textContent = message;
  pageMessage.classList.toggle("user-error", isError);
}

function renderUsers() {
  users.sort((a, b) => String(a.username).localeCompare(String(b.username)));
  userCount.textContent = `${users.length} ${users.length === 1 ? "user" : "users"}`;
  if (!users.length) {
    tableBody.innerHTML = '<tr><td colspan="4" class="user-empty">No user accounts found.</td></tr>';
    return;
  }
  tableBody.innerHTML = users.map(user => `
    <tr>
      <td><strong>${escapeHtml(user.username)}</strong></td>
      <td>${escapeHtml(user.branch)}</td>
      <td><span class="user-role-badge ${user.id === "2" ? "admin" : "branch"}">${user.id === "2" ? "Admin" : "Branch"}</span></td>
      <td><button class="user-edit-btn" type="button" data-user-key="${escapeHtml(user.key)}"><i class="fa-solid fa-pen" aria-hidden="true"></i> Edit</button></td>
    </tr>`).join("");
}

async function loadUsers() {
  showMessage("Manage login accounts and branch access.");
  try {
    let snapshot = await get(usersRef);
    if (!snapshot.exists() || !Object.keys(snapshot.val() || {}).length) {
      showMessage("Importing existing accounts into the database…");
      const response = await fetch("resources/username.json");
      if (!response.ok) throw new Error("Could not load the existing accounts.");
      const legacyUsers = await response.json();
      for (const user of legacyUsers) await push(usersRef, user);
      snapshot = await get(usersRef);
    }
    users = Object.entries(snapshot.val() || {}).map(([key, user]) => ({ key, ...user }));
    renderUsers();
    showMessage("User accounts are stored in the database.");
  } catch (error) {
    console.error("Unable to load user accounts:", error);
    userCount.textContent = "Unable to load users";
    tableBody.innerHTML = '<tr><td colspan="4" class="user-empty">Could not load users. Check the database connection and access rules.</td></tr>';
    showMessage("Could not load user accounts.", true);
  }
}

function closeModal() {
  modal.style.display = "none";
  form.reset();
  fields.recordId.value = "";
}

document.getElementById("newUserBtn").addEventListener("click", () => {
  form.reset();
  fields.recordId.value = "";
  document.getElementById("userModalTitle").textContent = "New user";
  document.getElementById("passwordHint").textContent = "(required)";
  fields.password.required = true;
  modal.style.display = "block";
  fields.username.focus();
});

document.getElementById("closeUserModal").addEventListener("click", closeModal);
document.getElementById("cancelUserBtn").addEventListener("click", closeModal);
modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });

tableBody.addEventListener("click", event => {
  const button = event.target.closest(".user-edit-btn");
  if (!button) return;
  const user = users.find(item => item.key === button.dataset.userKey);
  if (!user) return;
  fields.recordId.value = user.key;
  fields.username.value = user.username || "";
  fields.branch.value = user.branch || "";
  fields.role.value = user.id === "2" ? "2" : "1";
  fields.password.value = "";
  fields.password.required = false;
  document.getElementById("userModalTitle").textContent = "Edit user";
  document.getElementById("passwordHint").textContent = "(leave blank to keep current password)";
  modal.style.display = "block";
  fields.username.focus();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const username = fields.username.value.trim();
  const branch = fields.branch.value.trim();
  const role = fields.role.value;
  const password = fields.password.value;
  const recordId = fields.recordId.value;
  if (!username || !branch || (!recordId && !password)) return;
  const duplicate = users.some(user => user.key !== recordId && String(user.username).toLowerCase() === username.toLowerCase());
  if (duplicate) {
    showMessage("That username is already in use.", true);
    return;
  }
  const saveButton = document.getElementById("saveUserBtn");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  try {
    const account = { username, branch, id: role };
    if (password) account.password = password;
    if (recordId) await update(ref(database, `users/${recordId}`), account);
    else {
      await set(push(usersRef), account);
      if (role === "1") {
        const branchRef = ref(database, "branches");
        const branchSnapshot = await get(branchRef);
        const knownBranches = Object.values(branchSnapshot.val() || {}).map(value => String(value).toLowerCase());
        if (!knownBranches.includes(branch.toLowerCase())) await push(branchRef, branch);
      }
    }
    closeModal();
    showMessage(recordId ? "User updated." : "New user added.");
    await loadUsers();
  } catch (error) {
    console.error("Unable to save user:", error);
    showMessage("User could not be fully saved. Check database read/write access.", true);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save user";
  }
});

loadUsers();
