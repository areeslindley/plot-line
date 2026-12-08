import type {
  ErrorResponse,
  ShareResponse,
  SubmitResponse,
  TodayResponse,
} from '../../shared/plotline';

export const fetchToday = async (): Promise<TodayResponse> => {
  const res = await fetch('/api/today');
  const data = (await res.json()) as TodayResponse | ErrorResponse;
  if (data.type === 'error') throw new Error(data.message);
  return data;
};

export const postForecast = async (
  forecast: number[]
): Promise<SubmitResponse | ErrorResponse> => {
  const res = await fetch('/api/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forecast }),
  });
  return (await res.json()) as SubmitResponse | ErrorResponse;
};

export const postShare = async (): Promise<ShareResponse | ErrorResponse> => {
  const res = await fetch('/api/share', { method: 'POST' });
  return (await res.json()) as ShareResponse | ErrorResponse;
};
