import { Module } from '@nestjs/common';
import {
  ContentBuilderOwnerController,
  ContentBuilderPublicController,
} from './content-builder.controller.js';
import { ContentBuilderService } from './content-builder.service.js';

@Module({
  controllers: [ContentBuilderOwnerController, ContentBuilderPublicController],
  providers: [ContentBuilderService],
  exports: [ContentBuilderService],
})
export class ContentBuilderModule {}
