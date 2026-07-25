FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

# Install dependencies using legacy-peer-deps to avoid any conflict
RUN npm install --legacy-peer-deps

COPY . .

# Expose Next.js port
EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Use dev mode so that any frontend changes can be seen immediately
CMD ["npm", "run", "dev"]
