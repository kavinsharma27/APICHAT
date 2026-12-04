"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";

export default function SettingsPage() {
  const [darkMode, setDarkMode] = useState(false);
  const [themeOption, setThemeOption] = useState("system"); // light | dark | system

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="bg-primary text-white px-4 py-3 shadow-md">
        <div className="flex items-center gap-3 max-w-lg mx-auto">
          {/* Back Button */}
          <Link href="/chatlist" className="p-1 rounded-full hover:bg-blue-600 transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="text-xl font-semibold">Settings</h1>
        </div>
      </header>

      {/* Profile Header Card */}
      <section className="px-4 py-6 bg-card border-b border-border">
        <div className="flex items-center gap-4">
          {/* Avatar */}
          <div className="relative">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center text-white text-2xl font-bold">
              A
            </div>
            <span className="absolute bottom-0 right-0 w-4 h-4 bg-success rounded-full border-2 border-card"></span>
          </div>

          {/* Info */}
          <div className="flex-1">
            <h2 className="font-semibold text-lg text-foreground">APICHAT User</h2>
            <p className="text-sm text-muted-foreground">+1 555-123-4567</p>
          </div>

          {/* Edit Icon */}
          <Link
            href="/profile/edit"
            className="p-2 rounded-full hover:bg-muted transition-colors"
          >
            <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </Link>
        </div>
      </section>

      {/* Settings Menu */}
      <main className="max-w-lg mx-auto mt-2">
        {/* Account Section */}
        <section className="mb-6">
          <h3 className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Account
          </h3>
          <ul className="bg-card rounded-xl overflow-hidden shadow-sm border border-border">
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  Security & Privacy
                </span>
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <Link href="/profile/edit" className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between block">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  Edit Profile
                </span>
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
                  </svg>
                  Language
                </span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  English
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </span>
              </button>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  Notifications
                </span>
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </li>
          </ul>
        </section>

        {/* Preferences Section */}
        <section className="mb-6">
          <h3 className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Preferences
          </h3>
          <ul className="bg-card rounded-xl overflow-hidden shadow-sm border border-border">
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v14a4 4 0 01-4 4z" />
                  </svg>
                  Theme
                </span>
                <select 
                  value={themeOption}
                  onChange={(e) => setThemeOption(e.target.value)}
                  className="bg-transparent text-sm border border-border rounded-md px-2 py-1"
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </button>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Data Usage
                </span>
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Storage
                </span>
                <span className="text-sm text-muted-foreground">12 MB used</span>
              </button>
            </li>
          </ul>
        </section>

        {/* Help Section */}
        <section className="mb-6">
          <h3 className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Help
          </h3>
          <ul className="bg-card rounded-xl overflow-hidden shadow-sm border border-border">
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  Contact Us
                </span>
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
              <div className="h-px bg-border mx-4" />
            </li>
            <li>
              <button className="w-full text-left px-4 py-4 hover:bg-muted transition-colors flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  About
                </span>
                <span className="text-sm text-muted-foreground">v1.0.0</span>
              </button>
            </li>
          </ul>
        </section>

        {/* Spacing at bottom for mobile scroll */}
        <div className="h-8" />
      </main>
    </div>
  );
}
