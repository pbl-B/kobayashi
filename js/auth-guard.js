import { supabaseClient } from "./supabaseClient.js";
import { signOut } from "./auth.js";

// ログイン状態を確認
const { data: { session }, error } =
    await supabaseClient.auth.getSession();

if (error) {
    console.error("ログイン状態の確認に失敗しました:", error);
}

const isLoggedIn = !!session?.user;

// ログイン案内と落とし物情報の表示を切り替える
const loginRequired = document.getElementById("login-required");
const pageHeading = document.querySelector(".page-heading");
const searchArea = document.querySelector(".search-area");
const itemsSection = document.querySelector(".items-section");

if (loginRequired) {
    loginRequired.hidden = isLoggedIn;
}

[pageHeading, searchArea, itemsSection].forEach((element) => {
    if (element) {
        element.hidden = !isLoggedIn;
    }
});

// ログアウト処理
document.querySelectorAll(".logout-link").forEach((link) => {
    link.addEventListener("click", async (event) => {
        event.preventDefault();

        try {
            await signOut();
            window.location.replace("login.html");
        } catch (error) {
            alert("ログアウトに失敗しました。");
            console.error(error);
        }
    });
});
