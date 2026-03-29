from fastapi import APIRouter, HTTPException
from app.models.user import User
from app.schemas.user import UserCreate, UserLogin, UserResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse)
async def register(data: UserCreate):
    existing = await User.find_one(User.email == data.email)
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        name=data.name,
        email=data.email,
        hashed_password=data.password,  # plain text for now
    )
    await user.insert()

    return UserResponse(
        id=str(user.id),
        name=user.name,
        email=user.email,
        elo=user.elo,
        wins=user.wins,
        losses=user.losses,
        draws=user.draws,
        debate_history=user.debate_history,
        created_at=user.created_at,
    )


@router.post("/login", response_model=UserResponse)
async def login(data: UserLogin):
    user = await User.find_one(User.email == data.email)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if user.hashed_password != data.password:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return UserResponse(
        id=str(user.id),
        name=user.name,
        email=user.email,
        elo=user.elo,
        wins=user.wins,
        losses=user.losses,
        draws=user.draws,
        debate_history=user.debate_history,
        created_at=user.created_at,
    )
