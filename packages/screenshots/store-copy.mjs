// Order and sources of the store images. Texts for them are below, one entry per language of the app.
export const posters = [
  { theme: "map", source: "01-map", name: "01-map" },
  { theme: "spot", source: "02-spot", name: "02-spot" },
  { theme: "add", source: "03-add", name: "03-add" },
];

export const storeCopy = {
  en: {
    heading: "Store artwork",
    creative: "Header &amp; Search Results",
    headerLabel: "Header",
    searchLabel: "Search Results",
    header: ["Park your bike", "with ease"],
    headline: ["Find a place", "to park your bike"],
    search: ["Shared map", "Photos"],
    posters: {
      map: {
        title: "Bike parking<br>near you", subtitle: "A shared map, built by cyclists.",
        alt: "Map with bike parking spots around the user",
      },
      spot: {
        title: "See the spot<br>before you go", subtitle: "Check photos and get directions.",
        alt: "Parking spot card with photos and a Directions button",
      },
      add: {
        title: "Add a spot<br>for everyone", subtitle: "Place a marker and take a photo.",
        alt: "New parking spot form with a map and photos of a bike rack",
      },
    },
  },
  ru: {
    heading: "Изображения для витрины",
    creative: "Обложка и результаты поиска",
    headerLabel: "Обложка",
    searchLabel: "Результаты поиска",
    header: ["Велопарковки", "рядом с вами"],
    headline: ["Найдите, где", "оставить велосипед"],
    search: ["Общая карта", "Фото мест"],
    posters: {
      map: {
        title: "Велопарковки<br>рядом с вами", subtitle: "Общая карта от велосипедистов.",
        alt: "Карта с велопарковками вокруг пользователя",
      },
      spot: {
        title: "Фото места<br>и маршрут", subtitle: "Посмотрите парковку до поездки.",
        alt: "Карточка парковки с фото и кнопкой маршрута",
      },
      add: {
        title: "Добавьте<br>новое место", subtitle: "Поставьте маркер и сделайте фото.",
        alt: "Форма новой парковки с картой и фото стойки",
      },
    },
  },
};
