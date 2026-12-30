
import { signIn } from "./auth.js";

const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    loginError.textContent = "";

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const loginButton =
        loginForm.querySelector('button[type="submit"]');

    loginButton.disabled = true;

    try {
        // Supabaseでログイン認証
        await signIn(email, password);

        // ログイン成功
        window.location.href = "lostlist.html";

    } catch (error) {
        // ログイン失敗
        loginError.textContent =
            "メールアドレスまたはパスワードが正しくありません。";

    } finally {
        loginButton.disabled = false;
    }
});
