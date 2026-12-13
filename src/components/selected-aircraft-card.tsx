import Image from "next/image";

type SelectedAircraftCardProps = {
  name: string;
  tool?: string;
  registrations?: string;
  imageSrc?: string;
  onChange: () => void;
};

export function SelectedAircraftCard({
  name, tool,
  registrations,
  imageSrc,
  onChange,
}: SelectedAircraftCardProps) {
  return (
    <div className="airbar">
        <h1>{tool || "Aircraft"}</h1>
        {imageSrc && <Image src={imageSrc} alt="" width={72} height={44} className="hidden h-11 w-[72px] object-contain sm:block"/>}
        <strong title={registrations}>{name}</strong>
        <button type="button" onClick={onChange}>Change aircraft</button>
    </div>
  );
}
