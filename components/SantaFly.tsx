export default function SantaFly() {
  return (
    <>
      <span className="santa-gift santa-gift--1" aria-hidden="true">
        🎁
      </span>
      <span className="santa-gift santa-gift--2" aria-hidden="true">
        🎁
      </span>
      <span className="santa-gift santa-gift--3" aria-hidden="true">
        🎁
      </span>
      <span className="santa-gift santa-gift--4" aria-hidden="true">
        🎁
      </span>
      <span className="santa-gift santa-gift--5" aria-hidden="true">
        🎁
      </span>
      <div className="santa-fly" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/santa-sleigh.png" alt="" className="santa-fly__img" />
      </div>
    </>
  );
}
