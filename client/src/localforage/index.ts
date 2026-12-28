import localforage from "localforage";

localforage.config({
  name: "TrungTamDemo",
  storeName: "cacheStore",
});

export default localforage;
