import styles from './System.module.css';
import { cx } from 'base/classname';
import type { ComponentPropsWithRef } from 'react';

type ImageProps = ComponentPropsWithRef<'img'> & { alt: string };

export function Image({ alt, className, ...props }: ImageProps) {
  // Template sources also include user-supplied URLs and local AVIF assets.
  return <img {...props} alt={alt} className={cx(styles.media, className)} />;
}

export function VideoPlayer({ className, ...props }: ComponentPropsWithRef<'video'>) {
  return <video controls {...props} className={cx(styles.media, className)} />;
}

export function AudioPlayer({ className, ...props }: ComponentPropsWithRef<'audio'>) {
  return <audio controls {...props} className={cx(styles.media, className)} />;
}

export function TextLink({ className, target, rel, ...props }: ComponentPropsWithRef<'a'>) {
  return (
    <a
      {...props}
      target={target}
      rel={rel ?? (target === '_blank' ? 'noopener noreferrer' : undefined)}
      className={cx(styles.textLink, className)}
    />
  );
}
