import React from 'react';

interface BidiTokenProps {
  children: React.ReactNode;
  className?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  as?: 'bdi' | 'span';
}

/**
 * Isolates mixed-direction tokens (prices like `25 MAD`, points like `50 pts`,
 * dates `20/12/2026`, times `23:37`, URLs, @handles, and Latin brand names)
 * inside Arabic RTL text so numbers and punctuation never jump or reverse.
 */
export const BidiToken: React.FC<BidiTokenProps> = ({
  children,
  className = '',
  dir = 'ltr',
  as = 'bdi',
}) => {
  const classes = `inline-block tabular-nums [unicode-bidi:isolate] ${className}`.trim();
  if (as === 'span') {
    return (
      <span dir={dir} className={classes}>
        {children}
      </span>
    );
  }
  return (
    <bdi dir={dir} className={classes}>
      {children}
    </bdi>
  );
};
