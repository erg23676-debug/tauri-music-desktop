"use client";

import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export default function Home() {
  const [greetMsg, setGreetMsg] = useState("");
  const [name, setName] = useState("");

  async function greet() {
    // Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
    setGreetMsg(await invoke("greet", { name }));
  }

  return (
    <main className="m-0 flex flex-col justify-center pt-[10vh] text-center">
      <h1 className="text-center">Welcome to Tauri + Next.js</h1>

      <div className="flex justify-center">
        <a href="https://nextjs.org" target="_blank" rel="noreferrer">
          <img
            src="/react.svg"
            className="h-24 p-6 transition-[filter] duration-700 will-change-[filter] hover:[filter:drop-shadow(0_0_2em_#61dafb)]"
            alt="React logo"
          />
        </a>
        <a href="https://tauri.app" target="_blank" rel="noreferrer">
          <img
            src="/tauri.svg"
            className="h-24 p-6 transition-[filter] duration-700 will-change-[filter] hover:[filter:drop-shadow(0_0_2em_#24c8db)]"
            alt="Tauri logo"
          />
        </a>
        <a href="https://vite.dev" target="_blank" rel="noreferrer">
          <img
            src="/vite.svg"
            className="h-24 p-6 transition-[filter] duration-700 will-change-[filter] hover:[filter:drop-shadow(0_0_2em_#747bff)]"
            alt="Vite logo"
          />
        </a>
      </div>
      <p>Click on the Tauri, Next.js, and React logos to learn more.</p>

      <form
        className="flex justify-center"
        onSubmit={(e) => {
          e.preventDefault();
          greet();
        }}
      >
        <input
          id="greet-input"
          className="mr-[5px] rounded-lg border border-transparent bg-white px-[1.2em] py-[0.6em] text-base font-medium text-[#0f0f0f] shadow-[0_2px_2px_rgba(0,0,0,0.2)] outline-none transition-colors focus:border-[#396cd8] dark:bg-[#0f0f0f98] dark:text-white"
          onChange={(e) => setName(e.currentTarget.value)}
          placeholder="Enter a name..."
        />
        <button
          type="submit"
          className="cursor-pointer rounded-lg border border-transparent bg-white px-[1.2em] py-[0.6em] text-base font-medium text-[#0f0f0f] shadow-[0_2px_2px_rgba(0,0,0,0.2)] outline-none transition-colors hover:border-[#396cd8] active:border-[#396cd8] active:bg-[#e8e8e8] dark:bg-[#0f0f0f98] dark:text-white dark:active:bg-[#0f0f0f69]"
        >
          Greet
        </button>
      </form>
      <p>{greetMsg}</p>
    </main>
  );
}
