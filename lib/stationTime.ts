const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parse(value: string | null): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
}

function format(date: Date | null, includeYear: boolean, alwaysMinutes: boolean): string {
    if (!date) return 'Unavailable';
    const hour = date.getHours();
    const minutes = date.getMinutes();
    const clock = `${hour % 12 || 12}${alwaysMinutes || minutes ? `:${String(minutes).padStart(2, '0')}` : ''} ${hour < 12 ? 'AM' : 'PM'}`;
    return `${MONTHS[date.getMonth()]} ${date.getDate()}${includeYear ? `, ${date.getFullYear()}` : ''}, ${clock}`;
}

export function observationTime(value: string | null, now = new Date()): string {
    const date = parse(value);
    return format(date, !!date && date.getFullYear() !== now.getFullYear(), true);
}

export function changePeriod(from: string | null, to: string | null, now = new Date()): string {
    const start = parse(from);
    const end = parse(to);
    const spanningYears = !!start && !!end && start.getFullYear() !== end.getFullYear();
    return `${format(start, !!start && (spanningYears || start.getFullYear() !== now.getFullYear()), false)} – ${format(end, !!end && (spanningYears || end.getFullYear() !== now.getFullYear()), false)}`;
}
