// Branch stationery order history and admin order review.
import { database, ref, update, onValue, get } from "./firebaseConfig.js";

const reportContainer = document.getElementById("reportContainer");
const branchListDropdown = document.getElementById("branchList");
const statusFilter = document.getElementById("statusFilter");
const modal = document.getElementById("modal");
const modalStatusDropdown = document.getElementById("modalStatusDropdown");
const statusMessageInput = document.getElementById("Details");
const saveEditBtn = document.getElementById("saveEditBtn");
const closeModalBtn = document.getElementById("closeModalBtn");

const checkboxFields = {
    goldCover: "Gold Cover", KYCBooks: "KYC Book", Vocher: "Voucher", sticker: "Sticker", printingpaper: "Printing Paper",
    Inlandletter: "Inland Letter", whitecover: "White Envelope (Small)", whitecover1: "White Envelope (Big)",
    ctyrp: "Chitty Receipt Book", ctyvr: "Chitty Voucher", chiyform: "Chitty Form",
    rdbook: "RD Book", carbon: "Carbon Paper", pledgbook: "Pledge Book", cashbook: "Cash Book", ledger: "Ledger", stockregister: "Stock Register"
};

let currentEntries = [];
const requestedStatus = new URLSearchParams(location.search).get("status");
let activeStatus = ["order Success", "all", "Send", "Re-Send"].includes(requestedStatus) ? requestedStatus : "order Success";
let unsubscribeOrders = null;
let currentEditId = null;

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    }).format(date);
}

function renderOrders() {
    const entries = currentEntries.filter(({ data }) => {
        const status = String(data.status || "").trim().toLowerCase();
        if (activeStatus === "all") return true;
        if (activeStatus === "Send") return ["send", "order success", "order ok", "pending"].includes(status);
        return status === activeStatus.toLowerCase();
    });

    if (!entries.length) {
        reportContainer.innerHTML = '<p class="no-records"><i class="fa-regular fa-folder-open"></i><br>No orders match these filters.</p>';
        return;
    }

    reportContainer.innerHTML = entries.map(({ id, data, branch }) => {
        const itemBadges = Object.entries(checkboxFields)
            .filter(([key]) => data[key])
            .map(([, label]) => `<span class="badge">${escapeHtml(label)}</span>`).join("");
        const pledge = data.pledgeNumber
            ? `<p>NEXT PLEDGE : <b>${escapeHtml(data.pledgeNumber)}</b></p>` : "";
        const status = escapeHtml(data.status || "Pending");
        return `<article class="record-box">
            <div class="record-header"><h3><i class="fa-solid fa-building"></i> ${escapeHtml(branch)}</h3><p>${formatTimestamp(data.timestamp)}</p></div>
            <div class="record-content">${itemBadges || '<span class="badge">No items listed</span>'}${pledge}</div>
            <div class="record-footer">
              <div class="order-details-list">
                <div class="order-detail-row"><span class="order-detail-label"><i class="fa-solid fa-spinner" aria-hidden="true"></i> Status</span><span class="order-detail-value order-status-value">${status}</span></div>
                <div class="order-detail-row"><span class="order-detail-label"><i class="fa-solid fa-truck" aria-hidden="true"></i> Dispatch</span><span class="order-detail-value">${escapeHtml(data.Details || " ")}</span></div>
                <div class="order-detail-row"><span class="order-detail-label"><i class="fa-solid fa-comment" aria-hidden="true"></i> Remarks</span><span class="order-detail-value">${escapeHtml(data.mssge || " ")}</span></div>
              </div>
              <div class="action-buttons">
                <button class="btn-print" type="button" data-print-id="${escapeHtml(id)}" data-branch="${escapeHtml(branch)}" aria-label="Print order"><i class="fa-solid fa-print"></i></button>
                <button class="btn-edit-status" type="button" data-id="${escapeHtml(id)}" data-branch="${escapeHtml(branch)}" data-status="${status}">Update</button>
              </div>
            </div>
          </article>`;
    }).join("");
}

function fetchStationaryData(selectedBranch) {
    if (unsubscribeOrders) unsubscribeOrders();
    const collectionRef = ref(database, selectedBranch === "Full" ? "stationary" : `stationary/${selectedBranch}`);
    unsubscribeOrders = onValue(collectionRef, snapshot => {
        const entries = [];
        if (snapshot.exists()) {
            if (selectedBranch === "Full") {
                Object.entries(snapshot.val() || {}).forEach(([branch, records]) => {
                    Object.entries(records || {}).forEach(([id, data]) => entries.push({ id, data, branch }));
                });
            } else {
                Object.entries(snapshot.val() || {}).forEach(([id, data]) => entries.push({ id, data, branch: selectedBranch }));
            }
        }
        currentEntries = entries.sort((a, b) => new Date(b.data.timestamp).getTime() - new Date(a.data.timestamp).getTime());
        renderOrders();
    }, error => {
        console.error("Unable to load stationery orders:", error);
        reportContainer.innerHTML = '<p class="no-records">Could not load orders. Please try again.</p>';
    });
}

branchListDropdown.addEventListener("change", () => fetchStationaryData(branchListDropdown.value));
statusFilter.value = activeStatus;
statusFilter.addEventListener("change", () => {
    activeStatus = statusFilter.value;
    renderOrders();
});

async function loadBranches() {
    try {
        const response = await fetch("resources/droplist.json");
        if (!response.ok) throw new Error("Could not load branch list");
        const data = await response.json();
        const branchSnapshot = await get(ref(database, "branches"));
        const databaseBranches = branchSnapshot.exists() ? Object.values(branchSnapshot.val()) : [];
        const allBranches = [...new Map([...(data.branches || []), ...databaseBranches].map(branch => [String(branch).toLowerCase(), String(branch)])).values()]
            .sort((a, b) => a.localeCompare(b));
        branchListDropdown.replaceChildren();
        const allOption = document.createElement("option");
        allOption.value = "Full";
        allOption.textContent = "All branches";
        branchListDropdown.appendChild(allOption);
        allBranches.forEach(branch => {
            const option = document.createElement("option");
            option.value = branch;
            option.textContent = branch === "Full" ? "All branches" : branch;
            branchListDropdown.appendChild(option);
        });
        branchListDropdown.value = "Full";
        fetchStationaryData("Full");
    } catch (error) {
        console.error(error);
        reportContainer.innerHTML = '<p class="no-records">Could not load branch filters.</p>';
    }
}
loadBranches();

document.addEventListener("click", event => {
    const printButton = event.target.closest(".btn-print");
    if (printButton) {
        const entry = currentEntries.find(item => item.id === printButton.dataset.printId && item.branch === printButton.dataset.branch);
        if (!entry) return;

        const selectedItems = Object.entries(checkboxFields)
            .filter(([key]) => entry.data[key])
            .map(([, label]) => label);
        const rows = Math.max(1, selectedItems.length);
        const itemRows = Array.from({ length: rows }, (_, index) => `
            <tr><td>${index < selectedItems.length ? index + 1 : ""}</td><td>${index < selectedItems.length ? escapeHtml(selectedItems[index]) : ""}</td></tr>
        `).join("");

        const printFrame = document.createElement("iframe");
        printFrame.title = "Stationery order print preview";
        printFrame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
        printFrame.srcdoc = `<!doctype html>
          <html>
          <head>
          <meta charset="utf-8">
          <title>Stationery Order</title>
          <style>
            @page { 
            size: A4 portrait; 
            margin: 12mm; 
            }
            * { 
            box-sizing: border-box; 
            }
            body { 
            margin: 0; 
            font-family: Arial, 
            sans-serif; 
            color: #111; 
            }
            .print-sheet { 
            width: 100%; 
            min-height: 273mm; 
            margin: 0 auto; 
            padding: 5mm;
            }
            h1 {
             margin: 0; 
             text-align: center; 
             font-size: 29px; 
             line-height: 1.2; 
             }
            .subtitle { 
            margin: 2px 0 9px; 
            text-align: center; 
            font-size: 20px; 
            font-weight: 700; 
            }
            .branch { 
            margin: 0 0 8px; 
            font-size: 20px; 
            font-weight: 700; 
            font-style: italic; 
            }
            table { 
            width: 100%; 
            border-collapse: collapse; 
            font-size: 18px; 
            }
            th, td { 
            height: 17px; 
            padding: 12px 8px; 
            border: 1px solid #252525; 
            text-transform: Capitalize;           
            }
            th { 
            background: #850101; 
            color: #fff; 
            text-align: center; 
            }
            th:first-child,
             td:first-child { 
             width: 18%; 
             text-align: center;
            }
            td { 
            font-weight: 600; 
            }
            @media print {
             body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } 
             }
          </style>
          </head>
          <body>
          <main class="print-sheet">
            <h1>A R T LEASING</h1>
            <p class="subtitle">Stationery Order</p>
            <p class="branch">Branch : ${escapeHtml(entry.branch)}</p>
            <table>
            <thead>
            <tr>
            <th>Sl.no</th>
            <th>Items</th>
            </tr>
            </thead>
            <tbody>${itemRows}</tbody>
            </table>
          </main>
          </body>
          </html>`;
        printFrame.addEventListener("load", () => {
            const printWindow = printFrame.contentWindow;
            printWindow.addEventListener("afterprint", () => printFrame.remove(), { once: true });
            printWindow.focus();
            printWindow.print();
        }, { once: true });
        document.body.appendChild(printFrame);
        return;
    }

    const editButton = event.target.closest(".btn-edit-status");
    if (!editButton) return;
    currentEditId = editButton.dataset.id;
    saveEditBtn.dataset.branch = editButton.dataset.branch;
    modalStatusDropdown.value = editButton.dataset.status;
    const entry = currentEntries.find(item => item.id === currentEditId && item.branch === editButton.dataset.branch);
    statusMessageInput.value = entry?.data?.Details || "";
    modal.style.display = "block";
});

saveEditBtn.addEventListener("click", async () => {
    const branch = saveEditBtn.dataset.branch;
    if (!currentEditId || !branch) return;
    try {
        await update(ref(database, `stationary/${branch}/${currentEditId}`), {
            status: modalStatusDropdown.value,
            Details: statusMessageInput.value.trim()
        });
        modal.style.display = "none";
    } catch (error) {
        console.error("Could not update order:", error);
        alert("Could not update this order. Please try again.");
    }
});

closeModalBtn.addEventListener("click", () => { modal.style.display = "none"; });
modal.addEventListener("click", event => { if (event.target === modal) modal.style.display = "none"; });
