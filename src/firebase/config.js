// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBSe2aMim-a0fTwj7qqskzzRnmnQbRpsOI",
  authDomain: "nika-10089.firebaseapp.com",
  projectId: "nika-10089",
  storageBucket: "nika-10089.firebasestorage.app",
  messagingSenderId: "664990441646",
  appId: "1:664990441646:web:5d17d43c1587d1d1408d3f",
  measurementId: "G-FPZXT0K3WG"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export const auth = getAuth(app);
export const db = getFirestore(app);