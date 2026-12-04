"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";

// Mock chat data
const chats = [
  {
    id: 1,
    name: "John Doe",
    avatar: null,
    lastMessage: "Hey there! How are you doing?",
    time: "2m ago",
    unread: 2,
    online: true,
  },
  {
    id: 2,
    name: "APICHAT Support",
    avatar: "/logo.svg",
    lastMessage: "Welcome to APICHAT! Feel free to reach out for help.",
    time: "1h ago",
    unread: 0,
    online: true,
  },
  {
    id: 3,
    name: "Team Meeting",
    avatar: null,
    lastMessage: "Meeting scheduled for tomorrow at 3 PM",
    time: "3h ago",
    unread: 5,
    online: false,
  },
  {
    id: 4,
    name: "Sarah Wilson",
    avatar: null,
    lastMessage: "Thanks for sharing the document!",
    time: "Yesterday",
    unread: 0,
    online: true,
  },
];

export default function ChatListPage() {
  const [darkMode, setDarkMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter chats based on search query
  const filteredChats = chats.filter((chat) =>
    chat.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className={`min-h-screen ${darkMode ? "bg-gray-900 text-white" : "bg-background text-foreground"} transition-colors`}>
      {/* Header */}
      <header className="bg-primary text-white p-4 shadow-md">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          {/* Hamburger Menu */}
          <button className="p-2 rounded-full hover:bg-blue-600 transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* App Title */}
          <h1 className="text-xl font-semibold tracking-tight">APICHAT</h1>

          {/* Dark Mode Toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 rounded-full hover:bg-blue-600 transition-colors"
            aria-label="Toggle dark mode"
          >
            {darkMode ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>
        </div>

        {/* Search Bar */}
        <div className="mt-4 max-w-lg mx-auto">
          <div className="relative">
            <input
              type="text"
              placeholder="Search or start new chat"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-blue-600/50 text-white placeholder:text-blue-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-white/50 transition-all"
            />
            <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-blue-100" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>
      </header>

      {/* Chat List */}
      <main className="max-w-lg mx-auto mt-4 px-4">
        {filteredChats.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>No chats found</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredChats.map((chat) => (
              <li key={chat.id}>
                <Link
                  href={`/chat/${chat.id}`}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors group"
                >
                  {/* Avatar with Online Indicator */}
                  <div className="relative flex-shrink-0">
                    {chat.avatar ? (
                      <img
                        src={chat.avatar}
                        alt={chat.name}
                        className="w-12 h-12 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center text-white font-semibold text-lg">
                        {chat.name.charAt(0)}
                      </div>
                    )}
                    {chat.online && (
                      <span className="absolute bottom-0 right-0 block w-3 h-3 bg-success rounded-full border-2 border-background"></span>
                    )}
                  </div>

                  {/* Chat Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h3 className="font-medium text-[var(--foreground)] truncate">
                        {chat.name}
                      </h3>
                      <span className="text-xs text-muted-foreground ml-2">
                        {chat.time}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground truncate group-hover:text-foreground transition-colors">
                      {chat.lastMessage}
                    </p>
                  </div>

                  {/* Unread Badge */}
                  {chat.unread > 0 && (
                    <span className="flex-shrink-0 bg-primary text-white text-xs font-bold px-2 py-0.5 rounded-full min-w-[1.5rem] text-center">
                      {chat.unread}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>

      {/* Floating Action Button */}
      <button className="fixed bottom-6 right-6 bg-primary hover:bg-primary-hover text-white w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all active:scale-95 z-10">
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
      </button>
    </div>
  );
}
