import { getCurrentUser, signOut } from "./auth.js";

// ログイン状態を確認
const user = await getCurrentUser();

// 未ログインの場合は、bodyにguestクラスを追加
if (!user) {
    document.body.classList.add("guest");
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
