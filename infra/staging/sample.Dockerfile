# Makes the sample data: the development seed of today's shop, without its pages. Context: apps/web-ecommerce.
# It drops every table of the database it is given first, so that is always one made for this.
FROM node:22
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable
COPY . .
CMD ["yarn", "seed-ci"]
