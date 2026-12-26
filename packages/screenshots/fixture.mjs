import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";

// The address is built into the app, so it has to be the same in every run.
export const fixturePort = 4599;
const origin = `http://127.0.0.1:${fixturePort}`;

export const userLocation = { latitude: 52.23075, longitude: 21.018579 };
export const draftPhotos = ["draft-1", "draft-2"].map((name) => `${origin}/photos/${name}.jpg`);

const uuid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const firstNumber = 128;
export const spotId = uuid(firstNumber);

/** Answers like the API, but always with the same parkings and a signed-in user. */
export async function startFixture() {
  const parkings = JSON.parse(await readFile(new URL("./parkings.json", import.meta.url), "utf8"));
  const spots = parkings.map(([latitude, longitude], index) => ({
    id: uuid(firstNumber + index),
    number: firstNumber + index,
    coordinates: { latitude, longitude },
  }));
  const now = new Date().toISOString();
  const session = {
    session: {
      id: "screenshots", userId: "screenshots", token: "screenshots",
      createdAt: now, updatedAt: now, expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
    user: {
      id: "screenshots", name: "Brave Otter", email: "screenshots@example.com", emailVerified: true,
      image: null, role: "member", status: "active", createdAt: now, updatedAt: now,
    },
  };

  function answer({ pathname, searchParams }) {
    if (pathname === "/api/auth/get-session") return session;
    if (pathname === "/parking/map") {
      const [west, south, east, north] = ["west", "south", "east", "north"].map((side) => Number(searchParams.get(side)));
      return {
        markers: spots
          .filter(({ coordinates: { latitude, longitude } }) =>
            latitude >= south && latitude <= north && longitude >= west && longitude <= east)
          .map((spot) => ({ ...spot, kind: "spot", hasPhotos: spot.id === spotId || spot.number % 3 !== 0 })),
      };
    }
    if (pathname === `/parking/${spotId}`) {
      return {
        ...spots[0],
        status: "published",
        title: null,
        address: "Aleje Jerozolimskie, Warsaw",
        source: "osm",
        photos: ["spot-1", "spot-2"].map((name, index) => {
          const url = `${origin}/photos/${name}.jpg`;
          return { id: uuid(index + 1), url, thumbnailUrl: url };
        }),
      };
    }
    if (pathname === `/parking/${spotId}/photo-access`) return { canAdd: true };
    if (pathname === "/parking/nearby" || pathname === "/parking/mine") return { spots: [] };
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, origin);
    const photo = url.pathname.match(/^\/photos\/([a-z]+-\d)\.jpg$/)?.[1];
    if (photo) {
      const image = await readFile(new URL(`./assets/photos/${photo}.jpg`, import.meta.url)).catch(() => undefined);
      if (image) response.writeHead(200, { "Content-Type": "image/jpeg" }).end(image);
      else response.writeHead(404).end();
      return;
    }
    const body = request.method === "GET" ? answer(url) : undefined;
    if (!body) console.warn(`Мок API: нет ответа на ${request.method} ${request.url}`);
    response.writeHead(body ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(body ?? {}));
  });
  server.listen(fixturePort, "127.0.0.1");
  await once(server, "listening");
  return server;
}
