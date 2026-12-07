import darkBgLogo from "@assets/cowboymedia_servicehub_dark_trimmed.png";

interface BrandLogoProps {
  className?: string;
  alt?: string;
  "data-testid"?: string;
}

export function BrandLogo({
  className,
  alt = "CowboyMedia",
  "data-testid": dataTestId,
}: BrandLogoProps) {
  return (
    <span className="contents" data-testid={dataTestId}>
      <img
        src={darkBgLogo}
        alt={alt}
        loading="eager"
        className={`block ${className ?? ""}`}
      />
    </span>
  );
}
