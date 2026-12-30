import { getCurrentUser, signOut } from "./auth.js";

// ページが表示される前にログイン状態を確認
document.documentElement.style.visibility = "hidden";

const user = await getCurrentUser();

if (!user) {
    window.location.replace("login.html");
} else {
    document.documentElement.style.visibility = "visible";
}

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
