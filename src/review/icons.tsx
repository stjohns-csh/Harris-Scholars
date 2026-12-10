import type { ReactNode } from "react";

function Svg({ size = 20, children }: { size?: number; children: ReactNode }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }}>
      {children}
    </svg>
  );
}
export const UpIcon = () => (
  <Svg>
    <path d="M6 14l6-6 6 6" />
  </Svg>
);
export const DownIcon = () => (
  <Svg>
    <path d="M6 10l6 6 6-6" />
  </Svg>
);
export const RemoveIcon = () => (
  <Svg>
    <path d="M7 7l10 10M17 7L7 17" />
  </Svg>
);
export const BackIcon = () => (
  <Svg size={16}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Svg>
);
export const ArrowIcon = () => (
  <Svg>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const WarnIcon = () => (
  <Svg size={26}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4M12 17v.5" />
  </Svg>
);
export const FileIcon = () => (
  <Svg>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4" />
  </Svg>
);
