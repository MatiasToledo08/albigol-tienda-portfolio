// src/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDuMywq7jDCLfEv-70ca7BAcNjqWxTivAk",
  authDomain: "albigol-login.firebaseapp.com",
  projectId: "albigol-login",
  storageBucket: "albigol-login.firebasestorage.app",
  messagingSenderId: "561233440491",
  appId: "1:561233440491:web:f0d08084ca6c9ec96f18ae"
};
// Inicializamos Firebase
const app = initializeApp(firebaseConfig);

// Exportamos la autenticación y el proveedor de Google
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
