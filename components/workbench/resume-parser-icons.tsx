import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function ParserSvgIcon({ children, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? "h-5 w-5"}
      {...props}
    >
      {children}
    </svg>
  );
}

export function UploadCloudIcon(props: IconProps) {
  return (
    <ParserSvgIcon {...props}>
      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      <path d="m16 7-4-4-4 4" />
      <path d="M12 3v13" />
    </ParserSvgIcon>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <ParserSvgIcon {...props}>
      <path d="M12 3 4.5 6v5.5c0 4.5 3.1 7.8 7.5 9.5 4.4-1.7 7.5-5 7.5-9.5V6L12 3Z" />
      <path d="m8.8 12 2.2 2.2 4.3-4.4" />
    </ParserSvgIcon>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <ParserSvgIcon {...props}>
      <path d="M10.3 4.1 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.1a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </ParserSvgIcon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <ParserSvgIcon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </ParserSvgIcon>
  );
}
