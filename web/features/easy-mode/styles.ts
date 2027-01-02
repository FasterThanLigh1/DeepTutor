const BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-base transition-colors disabled:cursor-not-allowed";

export const easyPrimaryButton = `${BUTTON} bg-[var(--primary)] font-semibold text-[var(--primary-foreground)] disabled:bg-[var(--muted)] disabled:text-[var(--muted-foreground)]`;
export const easyOutlineButton = `${BUTTON} border-[1.5px] border-[var(--control-border)] font-semibold hover:bg-[var(--muted)]`;
export const easyQuietButton = `${BUTTON} font-medium hover:bg-[var(--muted)]`;

export const easyRows = "border-t border-[var(--border)]";
export const easyRow =
  "flex min-h-[60px] w-full items-center gap-4 border-b border-[var(--border)] px-2 py-3 text-left text-base transition-colors hover:bg-[var(--muted)] [&>svg]:size-[1.3rem] [&>svg]:shrink-0 [&>svg]:text-[var(--primary)]";

export const easyPage = "h-full overflow-y-auto";
export const easyColumn = "mx-auto flex w-full max-w-[44rem] flex-col gap-5 px-4 py-8 md:px-6";
export const easyTitle = "text-balance text-[1.6rem] font-semibold leading-tight";
