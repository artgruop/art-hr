import { database, ref, onValue } from "./firebaseConfig.js";


const collectionListDB = ref(database, "stationary"); // Fetch data from "stationary" collection

const orderTableBody = document.getElementById("orderTableBody");
const newCount = document.getElementById("dashboardNewCount");
const sentCount = document.getElementById("dashboardSentCount");
const totalCount = document.getElementById("dashboardTotalCount");

// Function to format date as DD/MM/YYYY
function formatDate(dateInput) {
    if (!dateInput) return "Unknown Date";

    let date = !isNaN(dateInput) && typeof dateInput === "number"
        ? new Date(dateInput)
        : (typeof dateInput === "string" && !isNaN(Date.parse(dateInput))
            ? new Date(dateInput)
            : null);

    if (!date || isNaN(date.getTime())) return "Invalid Date";

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
}

// Function to fetch last 5 orders
function fetchOrders() {
    onValue(collectionListDB, function (snapshot) {
        if (snapshot.exists()) {
            let ordersArray = [];

            snapshot.forEach(branchSnapshot => {
                const branchOrders = Object.entries(branchSnapshot.val()).map(([id, data]) => ({
                    id,
                    branch: data.hiddenBranchName || "Unknown Branch",
                    timestamp: data.timestamp ? new Date(data.timestamp).getTime() : 0,
                    formattedDate: data.timestamp ? formatDate(data.timestamp) : "Unknown Date",
                    status: data.status ? data.status.charAt(0).toUpperCase() + data.status.slice(1).toLowerCase() : "Pending"
                }));

                ordersArray = ordersArray.concat(branchOrders);
            });

            // Sort orders by timestamp (latest first) & get last 5
            ordersArray = ordersArray.sort((a, b) => b.timestamp - a.timestamp).slice(0, 8);

            const allOrders = [];
            snapshot.forEach(branchSnapshot => {
                Object.values(branchSnapshot.val() || {}).forEach(data => allOrders.push(data));
            });
            const isSent = order => ['send', 're-send'].includes(String(order.status || '').toLowerCase());
            if (newCount) newCount.textContent = allOrders.filter(order => !isSent(order)).length;
            if (sentCount) sentCount.textContent = allOrders.filter(isSent).length;
            if (totalCount) totalCount.textContent = allOrders.length;

            // Clear table before inserting new data
            orderTableBody.innerHTML = ordersArray.length === 0
                ? "<tr><td colspan='3'>No recent orders</td></tr>"
                : ordersArray.map(order => `
                    <tr>
                        <td>${escapeHtml(order.branch)}</td>
                        <td>${order.formattedDate}</td>
                        <td><span class="dashboard-status ${isSent(order) ? 'is-sent' : 'is-new'}">${escapeHtml(order.status)}</span></td>
                    </tr>
                `).join("");

        } else {
            orderTableBody.innerHTML = "<tr><td colspan='3'>No recent orders</td></tr>";
            if (newCount) newCount.textContent = '0';
            if (sentCount) sentCount.textContent = '0';
            if (totalCount) totalCount.textContent = '0';
        }
        if (!snapshot.exists()) {
            if (newCount) newCount.textContent = '0';
            if (sentCount) sentCount.textContent = '0';
            if (totalCount) totalCount.textContent = '0';
        }
    });
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

// Fetch data when page loads
fetchOrders();
