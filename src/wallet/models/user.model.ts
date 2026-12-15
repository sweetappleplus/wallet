import { Field, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('User')
export class UserModel {
  @Field(() => Int)
  id!: number;

  @Field()
  name!: string;
}
