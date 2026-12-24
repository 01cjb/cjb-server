export default function SantaFly() {
  return (
    <>
      <span className="santa-sparkle santa-sparkle--1" aria-hidden="true" />
      <span className="santa-sparkle santa-sparkle--2" aria-hidden="true" />
      <span className="santa-sparkle santa-sparkle--3" aria-hidden="true" />
      <span className="santa-sparkle santa-sparkle--4" aria-hidden="true" />
      <span className="santa-sparkle santa-sparkle--5" aria-hidden="true" />
      <div className="santa-fly" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/santa-sleigh.png" alt="" className="santa-fly__img" />
      </div>
    </>
  );
}
