import { login } from "../../shared/auth.js";

const form = document.getElementById("login-form");
const errorBox = document.getElementById("login-error");
const submit = document.getElementById("login-submit");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  submit.disabled = true;
  submit.textContent = "Connexion…";
  try {
    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;
    await login(username, password);
    const next = new URLSearchParams(location.search).get("next") || "/dashboard";
    location.replace(next.startsWith("/") ? next : "/dashboard");
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    submit.disabled = false;
    submit.textContent = "Se connecter";
  }
});
