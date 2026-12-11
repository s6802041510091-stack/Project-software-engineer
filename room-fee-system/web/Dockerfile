# อิมเมจสำหรับพัฒนา: โค้ดถูก mount จากเครื่องผ่าน docker-compose และรีโหลดเองเมื่อแก้ไฟล์
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000
CMD ["npm", "run", "dev"]
