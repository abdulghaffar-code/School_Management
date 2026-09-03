-- CreateTable
CREATE TABLE "LoginInviteToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginInviteToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LoginInviteToken_tokenHash_key" ON "LoginInviteToken"("tokenHash");

-- CreateIndex
CREATE INDEX "LoginInviteToken_userId_idx" ON "LoginInviteToken"("userId");

-- AddForeignKey
ALTER TABLE "LoginInviteToken" ADD CONSTRAINT "LoginInviteToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
