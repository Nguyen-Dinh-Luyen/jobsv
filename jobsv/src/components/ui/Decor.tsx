/** Các khối tròn trang trí trôi nhẹ trên banner màu (chỉ để nhìn) */
export default function Decor() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      <span className="absolute -right-10 -top-16 h-48 w-48 animate-float rounded-full bg-cyan-400/20" />
      <span className="absolute -bottom-20 left-1/3 h-40 w-40 animate-float rounded-full bg-emerald-400/15 [animation-delay:-3s]" />
      <span className="absolute -left-8 top-6 h-24 w-24 animate-float rounded-full border-[14px] border-white/10 [animation-delay:-5s]" />
      <span className="absolute right-[8%] top-3 hidden h-4 w-4 animate-float sm:block rounded-full bg-amber-300/70 [animation-delay:-1s]" />
    </div>
  );
}
