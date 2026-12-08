"use client";

export default function HomePage() {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-[#fdf8f7] text-[#1c1b1b]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#141010] border-t-transparent" />
        <p className="text-sm font-medium text-stone-600">Loading workspace...</p>
      </div>
    </div>
  );
}
