export { db } from './sdk-db.js';

export class EndpointError extends Error {
  constructor(message, parameters) {
    super(message);
    this.parameters = parameters;
  }
}

export class InputFile {
  constructor(bytes, filename, options) {
    Object.assign(this, { bytes, filename, options });
  }
}

export class BotApiError extends Error {}

export const messages = [];
export const documents = [];
export const api = {
  async getMe() {
    return { username: 'FoodTrackerTestBot' };
  },
  async sendMessage(message) {
    messages.push(message);
  },
  async sendDocument(document) {
    documents.push(document);
  },
};
