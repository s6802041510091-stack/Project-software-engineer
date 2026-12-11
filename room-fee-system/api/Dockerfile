# อิมเมจสำหรับพัฒนา: โค้ดถูก mount จากเครื่องผ่าน docker-compose และรีโหลดเองเมื่อแก้ไฟล์
FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
EXPOSE 4000
CMD ["npm", "run", "dev"]
