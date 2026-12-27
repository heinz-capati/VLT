export default function SplitLayout({ top, children }) {
  return (
    <div className="flex flex-1 flex-col bg-obs-bg">
      <section className="mx-auto w-full px-4 pt-2 pb-6 md:max-w-6xl md:px-8 md:pt-4 md:pb-8">
        {top}
      </section>

      <div className="flex-1 rounded-t-[32px] bg-porc-bg pb-[calc(7rem+env(safe-area-inset-bottom))] text-porc-ink md:pb-10">
        <div className="mx-auto w-full px-4 pt-6 md:max-w-6xl md:px-8 md:pt-8">
          {children}
        </div>
      </div>
    </div>
  );
}
