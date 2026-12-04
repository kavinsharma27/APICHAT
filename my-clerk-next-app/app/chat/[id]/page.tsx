"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

// Mock message data
const mockMessages = [
  { id: 1, sender: "them", content: "Hey! How's your project going?", time: "10:30 AM" },
  { id: 2, sender: "me", content: "Going well! Just setting up the backend.", time: "10:32 AM" },
  { id: 3, sender: "me", content: "I'll share the repo link soon.", time: "10:32 AM" },
  { id: 4, sender: "them", content: "Awesome, can't wait to see it!", time: "10:35 AM" },
];

export default function ChatPage({ params }: { params: { id: string } }) {
  const [messages, setMessages] = useState(mockMessages);
  const [inputText, setInputText] = useState("");
  const [showActions, setShowActions] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState<number | null>(null);

  // Get chat name from params for header
  const chatName = `Chat #${params.id}`;

  const handleSend = () => {
    if (!inputText.trim()) return;
    
    const newMessage = {
      id: messages.length + 1,
      sender: "me",
      content: inputText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    
    setMessages([...messages, newMessage]);
    setInputText("");
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Header */}
      <header className="bg-primary text-white px-4 py-3 shadow-md flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          {/* Back Button */}
          <Link href="/chatlist" className="p-1 rounded-full hover:bg-blue-600 transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>

          {/* Avatar */}
          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-white/80 to-white flex items-center justify-center text-primary font-semibold">
              {chatName.charAt(0)}
            </div>
            <span className="absolute bottom-0 right-0 block w-2.5 h-2.5 bg-success rounded-full border-2 border-primary"></span>
          </div>

          {/* Name */}
          <div className="min-w-0">
            <h2 className="font-semibold truncate">{chatName}</h2>
            <p className="text-xs text-blue-100">Online</p>
          </div>
        </div>

        {/* Actions Menu */}
        <div className="relative">
          <button
            onClick={() => setShowActions(!showActions)}
            className="p-2 rounded-full hover:bg-blue-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
            </svg>
          </button>

          {/* Dropdown */}
          {showActions && (
            <div className="absolute right-0 top-full mt-1 w-48 bg-card rounded-lg shadow-lg border border-border z-20 overflow-hidden">
              <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-3">
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                Reply
              </button>
              <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-3">
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                Forward
              </button>
              <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-3">
                <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                Share
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Messages Area */}
      <main className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMe = msg.sender === "me";
          
          return (
            <div key={msg.id}>
              {/* Message Context Menu (on long press or tap in real app) */}
              <div 
                className="relative cursor-pointer"
                onClick={() => setShowContextMenu(showContextMenu === msg.id ? null : msg.id)}
              >
                {/* Message Bubble */}
                <div className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] px-4 py-2 rounded-2xl relative ${
                      isMe
                        ? "bg-primary text-white rounded-tr-none"
                        : "bg-secondary text-foreground rounded-tl-none"
                    }`}
                  >
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                    <p className={`text-[10px] mt-1 text-right ${isMe ? "text-blue-100" : "text-muted-foreground"}`}>
                      {msg.time}
                    </p>
                  </div>
                </div>
              </div>

              {/* Context Menu Popup */}
              {showContextMenu === msg.id && (
                <div className="fixed bottom-20 left-4 bg-card rounded-lg shadow-xl border border-border z-30 overflow-hidden min-w-[180px]">
                  <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                    </svg>
                    Reply
                  </button>
                  <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                    Forward
                  </button>
                  <button className="w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors flex items-center gap-2 text-destructive">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </main>

      {/* Input Bar */}
      <footer className="border-t border-border bg-card p-3 safe-bottom">
        <div className="flex items-center gap-2 max-w-3xl mx-auto">
          {/* Attachment Button */}
          <button className="p-2 rounded-full hover:bg-muted transition-colors flex-shrink-0">
            <svg className="w-6 h-6 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </button>

          {/* Text Input */}
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type a message..."
            rows={1}
            className="flex-1 px-4 py-2 rounded-full border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none max-h-32"
          />

          {/* Send Button */}
          <button
            onClick={handleSend}
            disabled={!inputText.trim()}
            className={`p-3 rounded-full flex-shrink-0 transition-all ${
              inputText.trim()
                ? "bg-primary text-white hover:bg-primary-hover shadow-md active:scale-95"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          </button>
        </div>
      </footer>
    </div>
  );
}
