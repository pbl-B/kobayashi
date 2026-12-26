
import { getLostItems } from "./lostItems.js";

// HTMLの要素を取得
const itemList = document.getElementById("item-list");
const resultCount = document.getElementById("result-count");
const noResult = document.getElementById("no-result");

// 落とし物一覧を保存
let lostItems = [];

// HTMLに表示する文字列を安全に変換
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// 日付を表示用に変換
function formatDate(value) {
    if (!value) return "日付未登録";

    const date = String(value).slice(0, 10);
    const parts = date.split("-");

    if (parts.length === 3) {
        return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
    }

    return date;
}

// 落とし物一覧を表示
function displayLostItems(items) {
    itemList.innerHTML = "";

    items.forEach(item => {
        const card = document.createElement("article");
        card.className = "item-card";

        card.dataset.name = item.item_name ?? "";
        card.dataset.place = item.found_location ?? "";

        card.innerHTML = `
            <div class="item-image placeholder">
                落とし物
            </div>

            <div class="item-info">
                <h4>${escapeHTML(item.item_name)}</h4>

                <p>発見場所：
                    ${escapeHTML(item.found_location)}
                </p>

                <p>発見日：
                    ${escapeHTML(formatDate(item.found_date))}
                </p>

                <a href="lostdetail.html?id=${encodeURIComponent(item.item_id)}"
                   class="detail-button">
                    詳細を見る
                </a>
            </div>
        `;

        itemList.appendChild(card);
    });

    resultCount.textContent = items.length + "件の落とし物";
    noResult.hidden = items.length !== 0;
}

// キーワード検索
function searchItems() {
    const keyword = document.getElementById("keyword")
        .value.trim().toLowerCase();

    const filteredItems = lostItems.filter(item => {
        const name = (item.item_name ?? "").toLowerCase();
        const place = (item.found_location ?? "").toLowerCase();

        return name.includes(keyword) || place.includes(keyword);
    });

    displayLostItems(filteredItems);
}

// HTMLのonclickから呼び出せるようにする
window.searchItems = searchItems;

// Supabaseから一覧を取得
async function initializeLostList() {
    try {
        itemList.innerHTML = "<p>落とし物を読み込んでいます...</p>";

        lostItems = await getLostItems();

        displayLostItems(lostItems);

    } catch (error) {
        console.error("落とし物一覧取得エラー:", error);

        itemList.innerHTML =
            "<p>落とし物一覧を取得できませんでした。</p>";

        resultCount.textContent = "取得失敗";
        noResult.hidden = true;
    }
}

initializeLostList();
