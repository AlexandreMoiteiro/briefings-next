"use client";

type AircraftChoice<T extends string> = {
  value: T;
  name: string;
  registrations?: string;
  imageSrc?: string;
  imageAlt?: string;
  badge?: string;
};

type AircraftPickerProps<T extends string> = {
  title?: string;
  choices: readonly AircraftChoice<T>[];
  onSelect: (value: T) => void;
};

function GenericAircraftArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex h-24 w-24 items-center justify-center rounded-full border border-zinc-200 bg-white text-5xl text-zinc-400 shadow-sm">
        ✈
      </div>
    </div>
  );
}

export function AircraftPicker<T extends string>({
  title = "Choose aircraft",
  choices,
  onSelect,
}: AircraftPickerProps<T>) {
  return (
    <section className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
          Aircraft
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950">
          {title}
        </h2>
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        {choices.map((choice) => {
          return (
            <button
              key={choice.value}
              type="button"
              onClick={() => onSelect(choice.value)}
              className="group overflow-hidden rounded-3xl border border-zinc-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 flex w-full flex-col sm:w-[calc(50%_-_0.5rem)] lg:w-[calc(33.333%_-_0.667rem)] xl:w-[calc(25%_-_0.75rem)]"
            >
              <div className="relative flex h-44 w-full items-center justify-center overflow-hidden border-b border-zinc-100 bg-zinc-50 p-5">
                {choice.badge ? (
                  <span className="absolute right-3 top-3 rounded-full border border-zinc-200 bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500 backdrop-blur">
                    {choice.badge}
                  </span>
                ) : null}
                {choice.imageSrc ? (
                  <img
                    src={choice.imageSrc}
                    alt={choice.imageAlt || choice.name}
                    className={
                      choice.imageSrc.startsWith("/aircraft/da")
                        ? "w-full max-w-[340px] shrink-0 scale-[1.07] object-contain transition duration-200 group-hover:scale-[1.09]"
                        : "max-h-full max-w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                    }
                  />
                ) : (
                  <GenericAircraftArtwork />
                )}
              </div>

              <div className="w-full p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold tracking-tight text-zinc-950">
                    {choice.name}
                  </h3>
                  <span className="text-lg text-zinc-300 transition group-hover:translate-x-1 group-hover:text-zinc-700">
                    →
                  </span>
                </div>
                {choice.registrations ? (
                  <p className="mt-2 text-xs leading-5 text-zinc-500">
                    {choice.registrations}
                  </p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-5 text-center text-sm leading-6 text-zinc-600">
        Missing a registration?{" "}
        <a className="font-medium text-sky-800 underline underline-offset-4 hover:text-sky-950" href="/feedback">
          Contact me
        </a>{" "}
        with the registration and your email. I’ll let you know how to send the
        current weighing report, flight manual and applicable supplements.
      </p>
    </section>
  );
}

export type { AircraftChoice };
