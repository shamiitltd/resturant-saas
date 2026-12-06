import React from 'react';

export default function StorefrontLoading() {
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#161513]">
      <header className="h-16 border-b border-[#E5E1D8] bg-[#F7F6F2]">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="h-5 w-36 rounded bg-[#E5E1D8]" />
          <div className="h-9 w-28 rounded-lg bg-[#E5E1D8]" />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-4">
          <div className="h-4 w-40 rounded bg-[#E5E1D8]" />
          <div className="h-10 w-3/4 rounded bg-[#E5E1D8]" />
          <div className="h-5 w-2/3 rounded bg-[#EFECE6]" />
          <div className="pt-4">
            <div className="h-11 w-40 rounded-lg bg-[#E5E1D8]" />
          </div>
        </div>
      </main>
    </div>
  );
}
