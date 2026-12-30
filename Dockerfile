FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-alpine
WORKDIR /opt/permissionproof
COPY --from=build /src/package.json /src/LICENSE ./
COPY --from=build /src/node_modules node_modules
COPY --from=build /src/dist dist
COPY --from=build /src/packages/config/schema.json packages/config/schema.json
COPY --from=build /src/examples/shop/permissionproof.json examples/shop/permissionproof.json
WORKDIR /work
ENTRYPOINT ["node", "/opt/permissionproof/dist/cli.js"]
CMD ["test", "--demo", "corrected"]
