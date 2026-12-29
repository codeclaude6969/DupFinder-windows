interface MirazKbrLogoProps {
  className?: string;
}

export function MirazKbrLogo({ className = 'w-7 h-7' }: MirazKbrLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      role="img"
      aria-label="mirazKBR"
      className={className}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M50 22C62 22 66 34 97 28C86 52 66 60 54 66Q50 84 72 95Q45 94 46 66C34 60 14 52 3 28C34 34 38 22 50 22zM40 34a3 3 0 1 0 .1 0zM60 34a3 3 0 1 0 .1 0z"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M39 25Q33 14 40 6Q40 16 46 23zM61 25Q67 14 60 6Q60 16 54 23z"
      />
    </svg>
  );
}
