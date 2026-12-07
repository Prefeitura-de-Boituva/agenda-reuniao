import { forwardRef, useId } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  icon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, icon, rightElement, id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-caption font-medium text-neutral-700"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {icon && (
            <span className="pointer-events-none absolute left-3 text-neutral-400">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "flex min-h-11 sm:min-h-10 h-11 sm:h-10 w-full rounded-lg border bg-white px-3 text-base text-neutral-900 placeholder:text-neutral-500",
              "transition-colors duration-150",
              "focus:outline-none focus:ring-2 focus:ring-offset-0",
              icon && "pl-9",
              rightElement && "pr-11",
              error
                ? "border-danger focus:ring-danger-200"
                : "border-neutral-300 focus:border-primary focus:ring-primary-100",
              "disabled:cursor-not-allowed disabled:opacity-50",
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-0 flex items-center">{rightElement}</div>
          )}
        </div>
        {error && (
          <p className="text-tiny text-danger">{error}</p>
        )}
        {!error && helperText && (
          <p className="text-tiny text-neutral-600">{helperText}</p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";