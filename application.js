
import { getLostItemById } from "./lostItems.js";
import { createApplication } from "./applications.js";

// URLから落とし物IDを取得
const params = new URLSearchParams(window.location.search);
const itemId = params.get("id");

// 申請画面の処理
const applicationForm = document.getElementById("application-form");

if (applicationForm) {
    initializeApplicationPage();

    async function initializeApplicationPage() {
        const nameElement = document.getElementById("application-item-name");
        const placeElement = document.getElementById("application-item-place");
        const submitButton = applicationForm.querySelector('button[type="submit"]');

        try {
            if (!itemId) {
                throw new Error("落とし物IDが指定されていません。");
            }

            // Supabaseから対象の落とし物を取得
            const item = await getLostItemById(itemId);

            // 保管中の落とし物以外は申請できない
            if (item.status !== "stored") {
                throw new Error("この落とし物は現在申請できません。");
            }

            // 画面に落とし物の情報を表示
            nameElement.textContent = item.item_name;
            placeElement.textContent = `拾得場所：${item.found_location}`;

        } catch (error) {
            nameElement.textContent = "落とし物情報を取得できませんでした。";
            placeElement.textContent = "";
            submitButton.disabled = true;

            alert("落とし物情報の取得に失敗しました。落とし物一覧からもう一度選択してください。");
        }
    }

    // 申請内容を確認画面へ渡す
    applicationForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const datetime = document.getElementById("preferred-datetime").value;
        const message = document.getElementById("application-message").value.trim();

        if (!itemId || !datetime || !message) {
            alert("必須項目を入力してください。");
            return;
        }

        // datetime-localの入力値を日本時間としてISO形式に変換
        const preferredDatetime = new Date(`${datetime}:00+09:00`);

        if (Number.isNaN(preferredDatetime.getTime())) {
            alert("受け取り希望日時を正しく入力してください。");
            return;
        }

        const applicationData = {
            itemId: itemId,
            itemName: document.getElementById("application-item-name").textContent,
            preferredDatetime: preferredDatetime.toISOString(),
            message: message
        };

        // 確認画面へ申請内容を保存
        sessionStorage.setItem(
            "applicationData",
            JSON.stringify(applicationData)
        );

        window.location.href = "confirm.html";
    });
}


// 確認画面の処理
const confirmSubmitButton = document.getElementById("confirm-submit");

if (confirmSubmitButton) {
    initializeConfirmPage();

    function initializeConfirmPage() {
        const backButton = document.getElementById("confirm-back");

        const itemNameElement = document.getElementById("confirm-item-name");
        const datetimeElement = document.getElementById("confirm-datetime");
        const messageElement = document.getElementById("confirm-message");

        // 保存した申請内容を取得
        const savedData = sessionStorage.getItem("applicationData");

        if (!savedData) {
            alert("申請内容が見つかりません。最初からやり直してください。");
            window.location.href = "lostlist.html";
            return;
        }

        const applicationData = JSON.parse(savedData);

        // 確認画面に内容を表示
        itemNameElement.textContent = applicationData.itemName;

        datetimeElement.textContent = new Date(
            applicationData.preferredDatetime
        ).toLocaleString("ja-JP");

        messageElement.textContent = applicationData.message;

        // 入力画面に戻る
        backButton.addEventListener("click", function () {
            window.location.href =
                `application.html?id=${encodeURIComponent(applicationData.itemId)}`;
        });

        // 申請を確定する
        confirmSubmitButton.addEventListener("click", async function () {
            if (!confirm("この内容で受け取り申請を行いますか？")) {
                return;
            }

            confirmSubmitButton.disabled = true;

            try {
                // Supabaseに受け取り申請を登録
                await createApplication({
                    item_id: applicationData.itemId,
                    preferred_datetime: applicationData.preferredDatetime,
                    message: applicationData.message
                });

                // 登録成功後に保存データを削除
                sessionStorage.removeItem("applicationData");

                // 完了画面へ移動
                window.location.href = "complete.html";

            } catch (error) {
                alert("申請の登録に失敗しました。ログイン状態や入力内容を確認してください。");
                confirmSubmitButton.disabled = false;
            }
        });
    }
}
