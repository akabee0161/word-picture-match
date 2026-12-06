// 声・鳴き声を Web Audio で鳴らす。知育ゲームで共通。ゲームごとの決まりを入れない。
//
// ブラウザは画面に触れるまで音を出せない（特に iOS Safari）。最初のタッチ（「はじめる」）の中で
// unlock() を呼ぶと、AudioContext が使えるようになる。

export interface AudioPlayer {
  /** 最初のタッチの処理の中で呼ぶ。AudioContext を動かし、無音を 1 回鳴らして音を解禁する */
  unlock(): Promise<void>;
  /** 鳴っている音を止めてから鳴らす。読み込みが遅くても、後から叩いた方を優先する */
  play(url: string): Promise<void>;
  /** play と同じに鳴らし、鳴り終わったら true で解決する。stop()・別の play／playToEnd に切られたら false（呼んだ側は、そこで続きをやめる目印にする）。読み込めなければ reject */
  playToEnd(url: string): Promise<boolean>;
  /** 声を先に読み込んで、デコードしておく（鳴らさない）。最初のタッチで待たせないために、画面に出す前後に呼ぶ。失敗は握りつぶし、タップのときにやり直す */
  preload(urls: string[]): void;
  /** 鳴っている音と、読み込み中で鳴らしていない音を止める */
  stop(): void;
}

type SourceLike = {
  buffer: unknown;
  onended: (() => void) | null;
  connect(destination: unknown): unknown;
  start(when?: number): void;
  stop(): void;
};

type ContextLike = {
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  createBufferSource(): SourceLike;
  createBuffer(channels: number, length: number, sampleRate: number): unknown;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
};

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

export type AudioDeps = { context?: ContextLike; fetchFn?: FetchLike };

function defaultContext(): ContextLike {
  const w = window as unknown as {
    AudioContext?: new () => ContextLike;
    webkitAudioContext?: new () => ContextLike;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) {
    throw new Error('このブラウザは Web Audio に対応していない');
  }
  return new Ctor();
}

/** 音の長さを過ぎても鳴り終わりの知らせが来ないとき、先へ進めるまでの余裕 */
export const END_GRACE_MS = 3000;

/** 1 つの音の取得からデコードまでの期限。過ぎたら読み込めなかったことにする（次のタッチでやり直す） */
export const LOAD_TIMEOUT_MS = 10000;

export function createAudio(deps: AudioDeps = {}): AudioPlayer {
  let context: ContextLike | undefined = deps.context;
  const fetchFn: FetchLike = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const decoded = new Map<string, Promise<unknown>>();
  let playing: SourceLike | null = null;
  // play() ごとに増やす。読み込みの間に別の play()・stop() が来たら、古い方は鳴らさない
  let ticket = 0;

  const ctx = (): ContextLike => {
    context ??= defaultContext();
    return context;
  };

  // 鳴っている playToEnd の、終わりを待つ側。どの終わり方でも、必ず 1 回だけ解決する
  let settle: ((completed: boolean) => void) | null = null;
  const settleEnd = (completed: boolean) => {
    const resolve = settle;
    settle = null;
    resolve?.(completed);
  };

  const stopPlaying = () => {
    if (!playing) return;
    const source = playing;
    playing = null;
    source.onended = null;
    try {
      source.stop();
    } catch {
      // 鳴り終わった音を止めても例外になるブラウザがある。無視してよい
    }
    // 途中で切られた。最後まで鳴ったときだけ true にする
    settleEnd(false);
  };

  /** 前の音を止め、鳴らす用意をした source と、この要求の番号を返す。読み込みの間に別の play・stop が来ていたら null */
  const prepare = async (url: string): Promise<{ source: SourceLike; mine: number } | null> => {
    const mine = ++ticket;
    stopPlaying();
    const c = ctx();
    // suspended（最初のタッチの前）と、iOS が電話・画面ロックで止めた interrupted は、タップで動かし直す
    if (c.state !== 'running') {
      void c.resume().catch(() => {});
    }
    let buffer: unknown;
    try {
      buffer = await load(url);
    } catch (error) {
      // 読み込みの間に stop・別の再生が来ていたら、この失敗は伝えない（呼んだ側が、止めたあとに次の音を鳴らさないように）
      if (mine !== ticket) return null;
      throw error;
    }
    if (mine !== ticket) return null;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.connect(c.destination);
    return { source, mine };
  };

  const load = (url: string): Promise<unknown> => {
    let pending = decoded.get(url);
    if (!pending) {
      // 期限が切れたら、通信ごと止める（遅い回線で、使わない音のデータを取り続けないように）
      const abort = new AbortController();
      const loading = (async () => {
        const res = await fetchFn(url, { signal: abort.signal });
        if (!res.ok) {
          throw new Error(`${url}: 読み込めない（HTTP ${res.status}）`);
        }
        return ctx().decodeAudioData(await res.arrayBuffer());
      })();
      // 受信が途中で止まると、いつまでも終わらない（正解の後、次の問題へ進めなくなる）。期限を過ぎたら失敗にする
      let limit: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<never>((_, reject) => {
        limit = setTimeout(() => {
          abort.abort();
          reject(new Error(`${url}: 読み込めない（${LOAD_TIMEOUT_MS}ms を過ぎた）`));
        }, LOAD_TIMEOUT_MS);
      });
      // 止めた通信の失敗（AbortError）は、期限切れとして timedOut 側で伝えるので、ここでは握りつぶす
      loading.catch(() => {});
      pending = Promise.race([loading, timedOut]).finally(() => clearTimeout(limit));
      decoded.set(url, pending);
      // 失敗したものは覚えない（次のタッチでやり直せるように）
      pending.catch(() => decoded.delete(url));
    }
    return pending;
  };

  return {
    unlock() {
      // await の前に全部呼ぶ。await の後ろだと、タッチの処理の外になり、iOS が音を許さないことがある
      // iOS Safari の Web Audio は、消音スイッチで消える。これは利用者の意思なので、変えない
      // （鳴らないときは、「？」の保護者向けの案内で消音ボタンを確かめてもらう）
      const c = ctx();
      const resumed = c.resume();
      const silent = c.createBufferSource();
      silent.buffer = c.createBuffer(1, 1, 22050);
      silent.connect(c.destination);
      silent.start(0);
      return resumed;
    },

    async play(url) {
      const prepared = await prepare(url);
      // prepare の戻りから、ここが動くまでの間に stop・別の play が来ていたら、鳴らさない
      if (!prepared || prepared.mine !== ticket) return;
      const { source } = prepared;
      source.onended = () => {
        if (playing === source) playing = null;
      };
      playing = source;
      source.start(0);
    },

    async playToEnd(url) {
      const prepared = await prepare(url);
      if (!prepared || prepared.mine !== ticket) return false;
      const { source } = prepared;
      return new Promise<boolean>((resolve) => {
        // 鳴り終わりの知らせが届かないとき（iOS が電話などで音を止めた後など）に、遊びが止まったままにならないよう、
        // 音の長さ + 余裕の間に知らせが来なければ、鳴り終わったことにして先へ進める
        const duration = (source.buffer as { duration?: number } | null)?.duration;
        const base = typeof duration === 'number' && duration > 0 ? duration * 1000 : 10000;
        const watchdog = setTimeout(() => {
          if (playing === source) {
            playing = null;
            source.onended = null;
            try {
              source.stop();
            } catch {
              // 止まっている音を止めても例外になるブラウザがある。無視してよい
            }
          }
          settleEnd(true);
        }, base + END_GRACE_MS);
        settle = (completed) => {
          clearTimeout(watchdog);
          resolve(completed);
        };
        source.onended = () => {
          if (playing === source) playing = null;
          settleEnd(true);
        };
        playing = source;
        source.start(0);
      });
    },

    preload(urls) {
      for (const url of urls) {
        load(url).catch(() => {
          // 先読みの失敗は、タップのときにもう一度読むので、ここでは何もしない（load が失敗を覚えない）
        });
      }
    },

    stop() {
      ticket++;
      stopPlaying();
    },
  };
}
