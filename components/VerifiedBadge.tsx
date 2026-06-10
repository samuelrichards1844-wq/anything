"use client";

interface Props {
  size?: "sm" | "md" | "lg";
  style?: React.CSSProperties;
}

const SIZES = {
  sm: { outer: 16, inner: 10, fontSize: 8,  checkSize: 7  },
  md: { outer: 20, inner: 13, fontSize: 10, checkSize: 9  },
  lg: { outer: 26, inner: 17, fontSize: 13, checkSize: 11 },
};

export default function VerifiedBadge({ size = "md", style }: Props) {
  const s = SIZES[size];
  return (
    <span
      title="Identity Verified"
      style={{
        display:        "inline-flex",
        alignItems:     "center",
        justifyContent: "center",
        width:          s.outer,
        height:         s.outer,
        borderRadius:   "50%",
        background:     "linear-gradient(135deg,#D4A820,#F0C93A)",
        flexShrink:     0,
        ...style,
      }}
    >
      <svg
        width={s.checkSize}
        height={s.checkSize}
        viewBox="0 0 10 10"
        fill="none"
      >
        <polyline
          points="1.5,5 4,7.5 8.5,2.5"
          stroke="#050D18"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
