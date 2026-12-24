"use client";

import {
  ChevronsUpDownIcon,
  PaperclipIcon,
  PlusIcon,
  PrinterIcon,
  RepeatIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { taka } from "@/components/dashboard/daybook/daybook-notifications";
import type {
  DaybookMessage,
  DaybookPaymentAccountChoice,
  PaymentKind,
} from "@/components/dashboard/daybook/use-daybook-form";
import {
  MONEY_METHODS,
  PaymentAccountPicker,
} from "@/components/features/finance/payment-account-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * How the Quick Entry windows of the Daybook put the shadcn components
 * together, so a field, a list, a line or a button is the same in all of them.
 */

// The components keep their own size; on a phone they grow to a finger's.
const TOUCH = "max-md:h-10";
const TOUCH_SELECT = "w-full max-md:text-base max-md:data-[size=default]:h-10";

const WIDTHS = {
  full: "h-dvh max-h-dvh w-screen max-w-none rounded-none sm:max-w-none",
  medium: "max-h-[92dvh] sm:max-w-5xl",
  wide: "max-h-[92dvh] sm:max-w-6xl",
};

/** Tells the window that a value was picked; typing is noticed by itself. */
const PickedContext = createContext<() => void>(() => undefined);

export function DaybookWindow({
  aside,
  children,
  description,
  extras = true,
  message,
  onEdit,
  onOpenChange,
  onSave,
  open,
  saving,
  title,
  width = "wide",
}: {
  /** Shown beside the form, over it on a phone. */
  aside?: ReactNode;
  children: ReactNode;
  description: string;
  /** Print and Make recurring: in the client's layout, not built yet. */
  extras?: boolean;
  message: DaybookMessage | null;
  onEdit: () => void;
  onOpenChange: (open: boolean) => void;
  onSave: (closeAfterSave: boolean) => void;
  open: boolean;
  saving: boolean;
  title: string;
  width?: keyof typeof WIDTHS;
}) {
  const content = useRef<HTMLDivElement>(null);
  const edited = useRef(false);
  const [discarding, setDiscarding] = useState(false);

  useEffect(() => {
    if (message?.tone === "success") edited.current = false;
  }, [message]);

  const markEdited = () => {
    edited.current = true;
    onEdit();
  };

  // Escape, a click outside, X and Cancel must not throw typed work away.
  const requestClose = () => {
    if (saving) return;
    if (edited.current) setDiscarding(true);
    else onOpenChange(false);
  };

  // Start in the first field that can be changed. A phone starts at the top
  // instead, so its keyboard does not cover the window.
  const focusFirst = (event: Event) => {
    event.preventDefault();
    const first = window.matchMedia("(pointer: coarse)").matches
      ? null
      : content.current?.querySelector<HTMLElement>(
          "input:not([readonly]), [role=combobox]",
        );
    (first ?? content.current)?.focus();
  };

  return (
    <Dialog onOpenChange={(next) => !next && requestClose()} open={open}>
      <DialogContent
        onOpenAutoFocus={focusFirst}
        ref={content}
        className={cn(
          "flex flex-col gap-0 overflow-hidden p-0 max-md:[&>[data-slot=dialog-close]]:size-10",
          WIDTHS[width],
        )}
      >
        <DialogHeader className="border-b p-4 pr-12 sm:px-6">
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="relative flex min-h-0 flex-1">
          <div
            className={cn(
              "grid min-w-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain p-4 sm:p-6",
              aside && "max-lg:invisible",
            )}
            onInput={markEdited}
          >
            <PickedContext value={markEdited}>{children}</PickedContext>
          </div>
          {aside}
        </div>

        {message && !message.fieldId ? (
          <div className="px-4 pb-4 sm:px-6">
            <Alert
              role={message.tone === "error" ? "alert" : "status"}
              variant={message.tone === "error" ? "destructive" : "default"}
            >
              <AlertDescription
                className={
                  message.tone === "success" ? "text-emerald-700" : undefined
                }
              >
                {message.text}
              </AlertDescription>
            </Alert>
          </div>
        ) : null}

        <DialogFooter className="mx-0 mb-0 flex-row items-center rounded-none sm:px-6">
          <Button
            className={cn(TOUCH, "mr-auto")}
            onClick={requestClose}
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
          {extras ? (
            <>
              <Button
                className="max-md:hidden"
                disabled
                type="button"
                variant="ghost"
              >
                <PrinterIcon data-icon="inline-start" />
                Print
              </Button>
              <Button
                className="max-md:hidden"
                disabled
                type="button"
                variant="ghost"
              >
                <RepeatIcon data-icon="inline-start" />
                Make recurring
              </Button>
            </>
          ) : null}
          <Button
            className={TOUCH}
            disabled={saving}
            onClick={() => onSave(false)}
            type="button"
            variant="outline"
          >
            Save & New
          </Button>
          <Button
            className={TOUCH}
            disabled={saving}
            onClick={() => onSave(true)}
            type="button"
          >
            {saving ? "Saving…" : "Save & Close"}
          </Button>
        </DialogFooter>

        <AlertDialog onOpenChange={setDiscarding} open={discarding}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard this entry?</AlertDialogTitle>
              <AlertDialogDescription>
                What you typed is not saved yet.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className={TOUCH}>
                Keep editing
              </AlertDialogCancel>
              <AlertDialogAction
                className={TOUCH}
                onClick={() => onOpenChange(false)}
                variant="destructive"
              >
                Discard
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

/** The entry's total, beside the first fields. */
export function AmountTotal({ value }: { value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-4 self-start rounded-lg border bg-muted/50 px-4 py-3 lg:block lg:text-right">
      <div className="text-muted-foreground text-sm">Amount</div>
      <div className="font-semibold text-2xl tabular-nums lg:mt-1">
        {taka(value)}
      </div>
    </div>
  );
}

type FrameProps = {
  error?: string;
  hint?: ReactNode;
  id: string;
  label: string;
  required?: boolean;
};

/** shadcn Field with its label, hint and error in place. */
function FormField({
  children,
  className,
  error,
  hint,
  id,
  label,
  labelClassName,
  required,
}: FrameProps & {
  children: ReactNode;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <Field className={className} data-invalid={error ? true : undefined}>
      <FieldLabel className={cn("gap-0", labelClassName)} htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </FieldLabel>
      {children}
      {hint ? (
        <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      ) : null}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </Field>
  );
}

function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-1 text-destructive">
      *
    </span>
  );
}

/** Ties a control to the error or hint of its field. */
function describe(id: string, error?: string, hint?: ReactNode) {
  return {
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
    "aria-invalid": error ? true : undefined,
  };
}

export function TextField({
  onChange,
  placeholder = "Optional",
  readOnly,
  value,
  ...frame
}: FrameProps & {
  onChange?: (value: string) => void;
  placeholder?: string;
  /** A value the entry sets by itself: it can be read, not changed. */
  readOnly?: boolean;
  value: string;
}) {
  return (
    <FormField {...frame}>
      <Input
        {...describe(frame.id, frame.error, frame.hint)}
        className={cn(TOUCH, readOnly && "bg-muted/50")}
        id={frame.id}
        maxLength={120}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        readOnly={readOnly}
        value={value}
      />
    </FormField>
  );
}

export function DateField({
  id,
  label,
  onChange,
  value,
}: {
  id: string;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const picked = useContext(PickedContext);

  return (
    <FormField id={id} label={label}>
      <DatePicker
        className="h-8 max-md:h-10 max-md:text-base"
        closeOnSelect
        displayFormat="d MMM yyyy"
        id={id}
        label={label}
        // Choosing the chosen day again would empty the date.
        onChange={(next) => {
          if (!next) return;
          picked();
          onChange(next);
        }}
        value={value}
      />
    </FormField>
  );
}

export function NotesField({
  id,
  label = "Notes",
  onChange,
  value,
}: {
  id: string;
  label?: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <FormField id={id} label={label}>
      <Textarea
        className="min-h-28"
        id={id}
        maxLength={1000}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Optional"
        value={value}
      />
    </FormField>
  );
}

/** Attachments are in the client's layout, but can't be stored yet. */
export function AttachmentsField() {
  return (
    <Field>
      <FieldTitle>Attachments</FieldTitle>
      <div className="flex min-h-28 items-center justify-center gap-2 rounded-lg border border-dashed px-4 text-muted-foreground text-sm">
        <PaperclipIcon aria-hidden="true" className="size-4 shrink-0" />
        Not available yet
      </div>
    </Field>
  );
}

type ChoiceProps = {
  disabled?: boolean;
  onChange: (value: string) => void;
  options: readonly { disabled?: boolean; label: string; value: string }[];
  placeholder?: string;
  value: string;
};

function ChoiceControl({
  disabled,
  error,
  hint,
  id,
  onChange,
  options,
  placeholder,
  value,
}: ChoiceProps & Pick<FrameProps, "error" | "hint" | "id">) {
  const picked = useContext(PickedContext);

  return (
    <Select
      disabled={disabled}
      onValueChange={(next) => {
        picked();
        onChange(next);
      }}
      value={value}
    >
      <SelectTrigger
        {...describe(id, error, hint)}
        className={TOUCH_SELECT}
        id={id}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent align="start" position="popper" surface="plain">
        {options.map((option) => (
          <SelectItem
            className="max-md:py-2.5"
            disabled={option.disabled}
            key={option.value}
            value={option.value}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ChoiceField({
  error,
  hint,
  id,
  label,
  required,
  ...choice
}: FrameProps & ChoiceProps) {
  return (
    <FormField
      error={error}
      hint={hint}
      id={id}
      label={label}
      required={required}
    >
      <ChoiceControl {...choice} error={error} hint={hint} id={id} />
    </FormField>
  );
}

export function PaymentAccountField({
  choice,
  error,
  id,
  label = "Payment Account",
}: {
  choice: DaybookPaymentAccountChoice;
  error?: string;
  id: string;
  label?: string;
}) {
  const { account, accounts, failed, kind, loading } = choice;
  const picked = useContext(PickedContext);
  const problem = failed
    ? "Accounts could not be loaded. Close and retry."
    : error;
  const hint = account ? `Balance ${taka(account.balance)}` : undefined;

  return (
    <FormField error={problem} hint={hint} id={id} label={label} required>
      <PaymentAccountPicker
        {...describe(id, problem, hint)}
        accounts={accounts}
        className={cn(TOUCH, "max-md:text-base")}
        id={id}
        loading={loading}
        method={kind}
        onChange={(accountId) => {
          picked();
          choice.pick(accountId);
        }}
        value={account?.id ?? ""}
      />
    </FormField>
  );
}

export function PaymentMethodField({
  choice,
  id,
}: {
  choice: DaybookPaymentAccountChoice;
  id: string;
}) {
  return (
    <ChoiceField
      disabled={choice.loading || choice.failed}
      id={id}
      label="Payment Method"
      onChange={(kind) => choice.pickKind(kind as PaymentKind)}
      options={MONEY_METHODS.map((method) => ({
        ...method,
        disabled: !choice.hasKind(method.value),
      }))}
      value={choice.kind}
    />
  );
}

export type SearchOption = {
  /** Second line: a phone number or a company. */
  detail?: string;
  id: string;
  name: string;
  /** Short text at the end of the row, such as what is still owed. */
  note?: string;
};

type SearchProps = {
  loading?: boolean;
  /** What is searched: "supplier", "account". */
  noun: string;
  onPick: (option: SearchOption) => void;
  /** Lets a name that is not in the list be used. "" clears the field. */
  onTyped?: (name: string) => void;
  options: SearchOption[];
  value: string;
};

/** Names with a word that starts with the search come before the rest. */
function rankOption(_id: string, search: string, keywords: string[] = []) {
  const term = search.trim().toLowerCase();
  const [name = "", detail = ""] = keywords.map((word) => word.toLowerCase());
  if (` ${name}`.includes(` ${term}`)) return 1;
  if (name.includes(term)) return 0.6;
  return detail.includes(term) ? 0.3 : 0;
}

/** shadcn Combobox: a Popover with a Command list in it. */
function SearchControl({
  error,
  hint,
  id,
  label,
  loading,
  noun,
  onPick,
  onTyped,
  options,
  value,
}: SearchProps & Pick<FrameProps, "error" | "hint" | "id" | "label">) {
  const picked = useContext(PickedContext);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const isListed = options.some(
    (option) => option.name.trim().toLowerCase() === typed.toLowerCase(),
  );
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setSearch("");
  };

  return (
    <Popover modal onOpenChange={changeOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          {...describe(id, error, hint)}
          aria-expanded={open}
          aria-label={value ? `${label}: ${value}` : label}
          className={cn(
            TOUCH,
            "w-full min-w-0 justify-between font-normal max-md:text-base",
          )}
          id={id}
          role="combobox"
          type="button"
          variant="outline"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value || `Select ${noun}`}
          </span>
          <ChevronsUpDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command filter={rankOption}>
          <CommandInput
            maxLength={180}
            onValueChange={setSearch}
            placeholder={
              onTyped ? `Search or type a ${noun}` : `Search ${noun}`
            }
            value={search}
          />
          <CommandList>
            <CommandEmpty>
              {loading ? "Loading…" : `No ${noun} found`}
            </CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  className="max-md:py-2.5"
                  data-checked={option.name === value}
                  key={option.id}
                  keywords={[option.name, option.detail ?? ""]}
                  onSelect={() => {
                    picked();
                    onPick(option);
                    changeOpen(false);
                  }}
                  value={option.id}
                >
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate">{option.name}</span>
                    {option.detail ? (
                      <span className="truncate text-muted-foreground text-xs">
                        {option.detail}
                      </span>
                    ) : null}
                  </span>
                  {option.note ? (
                    <span className="shrink-0 text-amber-700 text-xs tabular-nums">
                      {option.note}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
            {onTyped && typed && !isListed ? (
              <CommandGroup forceMount>
                <CommandItem
                  className="max-md:py-2.5"
                  forceMount
                  onSelect={() => {
                    picked();
                    onTyped(typed);
                    changeOpen(false);
                  }}
                  value="daybook-use-typed"
                >
                  <PlusIcon />
                  <span className="truncate">Use “{typed}”</span>
                </CommandItem>
              </CommandGroup>
            ) : null}
            {onTyped && value && !typed ? (
              <CommandGroup>
                <CommandItem
                  className="max-md:py-2.5"
                  onSelect={() => {
                    picked();
                    onTyped("");
                    changeOpen(false);
                  }}
                  value="daybook-clear"
                >
                  <XIcon />
                  Clear {noun}
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function SearchField({
  error,
  hint,
  id,
  label,
  required,
  ...search
}: FrameProps & SearchProps) {
  return (
    <FormField
      error={error}
      hint={hint}
      id={id}
      label={label}
      required={required}
    >
      <SearchControl
        {...search}
        error={error}
        hint={hint}
        id={id}
        label={label}
      />
    </FormField>
  );
}

type LineColumn = {
  align?: "right";
  label: string;
  required?: boolean;
};

/**
 * The lines of an entry: a shadcn Table on desktop. On a phone the same rows
 * stack, and every field shows its own label.
 */
export function LineTable({
  children,
  columns,
  onAdd,
  onClear,
}: {
  children: ReactNode;
  columns: LineColumn[];
  onAdd?: () => void;
  onClear?: () => void;
}) {
  return (
    <div className="grid min-w-0 gap-3">
      <div className="overflow-hidden rounded-lg border">
        <Table className="max-md:block md:table-fixed">
          <TableHeader className="bg-muted/50 max-md:hidden">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10 text-center">#</TableHead>
              {columns.map((column) => (
                <TableHead
                  className={
                    column.align === "right" ? "pr-4.5 text-right" : undefined
                  }
                  key={column.label}
                >
                  {column.label}
                  {column.required ? <RequiredMark /> : null}
                </TableHead>
              ))}
              {onAdd ? (
                <TableHead className="w-12">
                  <span className="sr-only">Remove</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">{children}</TableBody>
        </Table>
      </div>
      {onAdd ? (
        <div className="flex gap-2">
          <Button
            className={TOUCH}
            onClick={onAdd}
            type="button"
            variant="outline"
          >
            <PlusIcon data-icon="inline-start" />
            Add line
          </Button>
          <Button
            className={TOUCH}
            onClick={onClear}
            type="button"
            variant="ghost"
          >
            Clear lines
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function LineRow({
  children,
  number,
  onRemove,
}: {
  children: ReactNode;
  number: number;
  onRemove?: () => void;
}) {
  return (
    <TableRow className="hover:bg-transparent has-aria-expanded:bg-transparent max-md:grid max-md:grid-cols-2 max-md:items-center max-md:gap-3 max-md:p-3">
      <TableCell
        className={cn(
          "text-muted-foreground tabular-nums max-md:p-0 md:pt-3.5 md:text-center md:align-top",
          !onRemove && "max-md:hidden",
        )}
      >
        <span className="md:hidden">Line </span>
        {number}
      </TableCell>
      {children}
      {onRemove ? (
        <TableCell className="md:align-top max-md:col-start-2 max-md:row-start-1 max-md:justify-self-end max-md:p-0">
          <Button
            aria-label={`Remove line ${number}`}
            className="text-muted-foreground hover:text-destructive max-md:size-10"
            onClick={onRemove}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Trash2Icon />
          </Button>
        </TableCell>
      ) : null}
    </TableRow>
  );
}

/** A cell with a field in it; the label shows only on a phone. */
function LineCell({
  children,
  error,
  half,
  id,
  label,
  required,
}: Omit<FrameProps, "hint"> & {
  children: ReactNode;
  /** Shares its row with the next field on a phone. */
  half?: boolean;
}) {
  return (
    <TableCell
      className={cn(
        "whitespace-normal max-md:p-0 md:align-top",
        !half && "max-md:col-span-2",
      )}
    >
      <FormField
        className="md:gap-1"
        error={error}
        id={id}
        label={label}
        labelClassName="md:sr-only"
        required={required}
      >
        {children}
      </FormField>
    </TableCell>
  );
}

type LineProps = { half?: boolean } & Omit<FrameProps, "hint">;

export function LineText({
  onChange,
  placeholder,
  value,
  ...cell
}: LineProps & {
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}) {
  return (
    <LineCell {...cell}>
      <Input
        {...describe(cell.id, cell.error)}
        className={TOUCH}
        id={cell.id}
        maxLength={220}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </LineCell>
  );
}

export function LineAmount({
  onChange,
  value,
  ...cell
}: LineProps & { onChange: (value: string) => void; value: string }) {
  return (
    <LineCell {...cell}>
      <Input
        {...describe(cell.id, cell.error)}
        autoComplete="off"
        className={cn(TOUCH, "text-right tabular-nums")}
        id={cell.id}
        inputMode="decimal"
        onChange={(event) => onChange(event.target.value)}
        placeholder="0"
        value={value}
      />
    </LineCell>
  );
}

export function LineChoice({
  error,
  half,
  id,
  label,
  required,
  ...choice
}: LineProps & ChoiceProps) {
  return (
    <LineCell
      error={error}
      half={half}
      id={id}
      label={label}
      required={required}
    >
      <ChoiceControl {...choice} error={error} id={id} />
    </LineCell>
  );
}

export function LineSearch({
  error,
  half,
  id,
  label,
  required,
  ...search
}: LineProps & SearchProps) {
  return (
    <LineCell
      error={error}
      half={half}
      id={id}
      label={label}
      required={required}
    >
      <SearchControl {...search} error={error} id={id} label={label} />
    </LineCell>
  );
}

/** Text in a line that can't be changed. */
export function LineFixed({ children }: ComponentProps<"td">) {
  return (
    <TableCell className="whitespace-normal max-md:col-span-2 max-md:p-0 md:pt-3.5 md:align-top">
      {children}
    </TableCell>
  );
}
